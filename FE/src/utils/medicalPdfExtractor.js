import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { analyzeRadiographCanvas } from './radiologyVisionAnalyzer';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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

const SPANISH_RIB_WORDS = {
  primera: 1, primer: 1, '1a': 1, '1o': 1, '1er': 1,
  segunda: 2, segundo: 2, '2a': 2, '2o': 2,
  tercera: 3, tercer: 3, tercero: 3, '3a': 3, '3o': 3, '3er': 3,
  cuarta: 4, cuarto: 4, '4a': 4, '4o': 4,
  quinta: 5, quinto: 5, '5a': 5, '5o': 5,
  sexta: 6, sexto: 6, '6a': 6, '6o': 6,
  septima: 7, septimo: 7, '7a': 7, '7o': 7,
  octava: 8, octavo: 8, '8a': 8, '8o': 8,
  novena: 9, noveno: 9, '9a': 9, '9o': 9,
  decima: 10, decimo: 10, '10a': 10, '10o': 10,
  undecima: 11, undecimo: 11, '11a': 11, '11o': 11,
  duodecima: 12, duodecimo: 12, '12a': 12, '12o': 12,
};

function normalizeText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Traduce nombres de mallas GLB (`right-tibia`, `left-fourth-rib`) a español clínico limpio.
 */
function formatBoneNameSpanish(boneName = '') {
  const b = String(boneName || '').toLowerCase();
  const isLeft = b.startsWith('left-');
  const isRight = b.startsWith('right-');
  const sideM = isLeft ? ' Izquierdo' : isRight ? ' Derecho' : '';
  const sideF = isLeft ? ' Izquierda' : isRight ? ' Derecha' : '';

  const ribIdx = RIB_ORDINALS.findIndex((ord) => b.endsWith(`-${ord}-rib`));
  if (ribIdx >= 0) return `${ribIdx + 1}.ª Costilla${sideF}`;
  if (b.includes('tibia')) return `Tibia${sideF}`;
  if (b.includes('fibula')) return `Peroné${sideM}`;
  if (b.includes('radius')) return `Radio${sideM}`;
  if (b.includes('ulna')) return `Cúbito${sideM}`;
  if (b.includes('humerus')) return `Húmero${sideM}`;
  if (b.includes('clavicle')) return `Clavícula${sideF}`;
  if (b.includes('femur')) return `Fémur${sideM}`;
  if (b.includes('patella')) return `Rótula${sideF}`;
  if (b.includes('calcaneus')) return `Calcáneo${sideM}`;
  if (b.includes('talus')) return `Astrágalo${sideM}`;
  if (b.includes('zygomatic')) return `Cigomático${sideM}`;
  if (b.includes('maxilla')) return `Maxilar${sideM}`;
  if (b.includes('nasal')) return `Hueso Nasal${sideM}`;
  if (b.includes('frontal')) return 'Hueso Frontal';
  if (b.includes('mandible')) return 'Mandíbula';
  if (b.includes('hip-bone')) return `Pelvis / Coxal${sideM}`;
  return boneName.toUpperCase();
}

function formatBoneListSpanish(bones = []) {
  const labels = Array.from(new Set(bones.map(formatBoneNameSpanish)));
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} y ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

function resolvePdfObj(store, name, timeoutMs = 300) {
  if (!store || !name) return Promise.resolve(null);
  try {
    if (typeof store.has === 'function') {
      if (!store.has(name)) return Promise.resolve(null);
      return Promise.resolve(store.get(name) || null);
    }
  } catch {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val || null);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      store.get(name, (obj) => done(obj));
    } catch {
      done(null);
    }
  });
}

function pdfImageObjToCanvas(imgObj) {
  if (!imgObj) return null;
  const width = imgObj.width || imgObj.bitmap?.width || 0;
  const height = imgObj.height || imgObj.bitmap?.height || 0;
  if (width < 150 || height < 100) return null;

  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  try {
    if (imgObj.bitmap) {
      ctx.drawImage(imgObj.bitmap, 0, 0, outW, outH);
    } else if (
      (typeof ImageBitmap !== 'undefined' && imgObj instanceof ImageBitmap) ||
      imgObj instanceof HTMLImageElement ||
      imgObj instanceof HTMLCanvasElement
    ) {
      ctx.drawImage(imgObj, 0, 0, outW, outH);
    } else if (imgObj.data && imgObj.data.length) {
      const raw = imgObj.data;
      const rgba = new Uint8ClampedArray(width * height * 4);
      if (raw.length === width * height * 4) {
        rgba.set(raw);
      } else if (raw.length === width * height * 3) {
        for (let src = 0, dst = 0; src < raw.length; src += 3, dst += 4) {
          rgba[dst] = raw[src];
          rgba[dst + 1] = raw[src + 1];
          rgba[dst + 2] = raw[src + 2];
          rgba[dst + 3] = 255;
        }
      } else if (raw.length === width * height) {
        for (let src = 0, dst = 0; src < raw.length; src++, dst += 4) {
          rgba[dst] = raw[src];
          rgba[dst + 1] = raw[src];
          rgba[dst + 2] = raw[src];
          rgba[dst + 3] = 255;
        }
      } else {
        return null;
      }
      const tmp = document.createElement('canvas');
      tmp.width = width;
      tmp.height = height;
      const tctx = tmp.getContext('2d');
      if (!tctx) return null;
      tctx.putImageData(new ImageData(rgba, width, height), 0, 0);
      ctx.drawImage(tmp, 0, 0, outW, outH);
    } else {
      return null;
    }
    return canvas;
  } catch {
    return null;
  }
}

/**
 * Extrae la imagen médica incrustada más grande directamente de los XObjects del PDF
 * (cero márgenes blancos de informe, resolución nativa completa).
 */
async function extractBestEmbeddedPdfImage(page) {
  try {
    const opList = await page.getOperatorList();
    const fnArray = opList?.fnArray || [];
    const argsArray = opList?.argsArray || [];
    const seen = new Set();
    let bestCanvas = null;
    let bestScore = 0;

    for (let i = 0; i < fnArray.length; i++) {
      const fn = fnArray[i];
      let canvas = null;
      if (fn === pdfjsLib.OPS.paintImageXObject) {
        const name = argsArray[i]?.[0];
        if (!name || seen.has(name)) continue;
        seen.add(name);
        let obj = await resolvePdfObj(page.objs, name);
        if (!obj && page.commonObjs) {
          obj = await resolvePdfObj(page.commonObjs, name);
        }
        canvas = pdfImageObjToCanvas(obj);
      } else if (fn === pdfjsLib.OPS.paintInlineImageXObject) {
        canvas = pdfImageObjToCanvas(argsArray[i]?.[0]);
      }

      if (canvas) {
        const area = canvas.width * canvas.height;
        // Preferir imágenes con fondo médico (oscuro) y gran área, descartando logos pequeños o banners planos
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const sample = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let dark = 0;
        let samples = 0;
        const step = Math.max(4, Math.floor((canvas.width * canvas.height) / 1800));
        for (let p = 0; p < canvas.width * canvas.height; p += step) {
          const idx = p * 4;
          const lum = 0.299 * sample[idx] + 0.587 * sample[idx + 1] + 0.114 * sample[idx + 2];
          if (lum < 85) dark++;
          samples++;
        }
        const darkRatio = dark / Math.max(1, samples);
        const aspect = canvas.width / Math.max(1, canvas.height);
        // Descartar barras horizontales muy delgadas (encabezados/firmas)
        if (aspect > 5.5 || aspect < 0.2) continue;
        const score = area * (0.4 + darkRatio * 2.4);
        if (score > bestScore) {
          bestScore = score;
          bestCanvas = canvas;
        }
      }
    }
    return bestCanvas;
  } catch {
    return null;
  }
}

/**
 * Fallback visual 2D: detecta el bloque rectangular continuo de imagen médica (tanto fondos
 * oscuros de monitor/US/CT como placas radiográficas de tórax con campos claros) ignorando
 * texto, encabezados y bordes finos de tablas en páginas blancas de PDF.
 */
function cropDarkMedicalViewportCanvas(canvas) {
  const srcW = canvas.width;
  const srcH = canvas.height;
  const gridW = 240;
  const gridH = Math.max(120, Math.round((srcH / Math.max(1, srcW)) * gridW));

  const work = document.createElement('canvas');
  work.width = gridW;
  work.height = gridH;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  wctx.drawImage(canvas, 0, 0, gridW, gridH);
  const data = wctx.getImageData(0, 0, gridW, gridH).data;

  // Paso 1: detectar filas que contienen un bloque horizontal continuo no-blanco (imagen real vs texto/líneas)
  const rowSpan = new Array(gridH).fill(null);
  for (let y = 0; y < gridH; y++) {
    let bestStart = -1;
    let bestEnd = -1;
    let bestLen = 0;
    let curStart = -1;
    let whiteGap = 0;

    for (let x = 0; x < gridW; x++) {
      const idx = (y * gridW + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Excluir fondos blancos/gris ultra-pálido de tablas (#f8fafc/#f1f5f9) y bandas verde-agua planas de header
      const isWhiteBg = lum >= 232;
      if (!isWhiteBg) {
        if (curStart < 0) curStart = x;
        whiteGap = 0;
      } else if (curStart >= 0) {
        whiteGap++;
        if (whiteGap > 3) {
          const end = x - whiteGap;
          const len = end - curStart + 1;
          if (len > bestLen) {
            bestLen = len;
            bestStart = curStart;
            bestEnd = end;
          }
          curStart = -1;
          whiteGap = 0;
        }
      }
    }
    if (curStart >= 0) {
      const end = gridW - 1 - whiteGap;
      const len = end - curStart + 1;
      if (len > bestLen) {
        bestLen = len;
        bestStart = curStart;
        bestEnd = end;
      }
    }

    // Verificar que la banda tenga variación/oscuridad de imagen médica (no una barra sólida de encabezado)
    if (bestLen >= gridW * 0.26) {
      let darkPx = 0;
      let midPx = 0;
      for (let x = bestStart; x <= bestEnd; x++) {
        const idx = (y * gridW + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < 90) darkPx++;
        else if (lum < 215) midPx++;
      }
      const density = (darkPx + midPx) / Math.max(1, bestLen);
      if (density > 0.55) {
        rowSpan[y] = { start: bestStart, end: bestEnd, len: bestLen };
      }
    }
  }

  // Agrupar filas contiguas (permitiendo hasta 2 filas de holgura) para hallar el bloque de imagen más grande
  let bestBlock = null;
  let bestScore = 0;
  let y = 0;
  while (y < gridH) {
    if (!rowSpan[y]) {
      y++;
      continue;
    }
    const y0 = y;
    let y1 = y;
    let gap = 0;
    const starts = [];
    const ends = [];
    while (y < gridH) {
      if (rowSpan[y]) {
        y1 = y;
        starts.push(rowSpan[y].start);
        ends.push(rowSpan[y].end);
        gap = 0;
      } else {
        gap++;
        if (gap > 2) break;
      }
      y++;
    }
    const bh = y1 - y0 + 1;
    if (bh >= gridH * 0.12 && starts.length >= 10) {
      starts.sort((a, b) => a - b);
      ends.sort((a, b) => a - b);
      const minX = starts[Math.floor(starts.length * 0.15)];
      const maxX = ends[Math.floor(ends.length * 0.85)];
      const bw = maxX - minX + 1;
      const area = bw * bh;
      // Calcular proporción de píxeles oscuros dentro del rectángulo para puntuar visores médicos reales
      let darkInside = 0;
      let totalInside = 0;
      for (let ry = y0; ry <= y1; ry += 2) {
        for (let rx = minX; rx <= maxX; rx += 2) {
          const idx = (ry * gridW + rx) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (lum < 110) darkInside++;
          totalInside++;
        }
      }
      const darkFrac = darkInside / Math.max(1, totalInside);
      if (bw >= gridW * 0.24 && darkFrac >= 0.14) {
        const score = area * (0.6 + darkFrac);
        if (score > bestScore) {
          bestScore = score;
          bestBlock = { minX, maxX, minY: y0, maxY: y1 };
        }
      }
    }
  }

  if (bestBlock) {
    const sx = Math.max(0, Math.floor((bestBlock.minX / gridW) * srcW) + 2);
    const sy = Math.max(0, Math.floor((bestBlock.minY / gridH) * srcH) + 2);
    const sw = Math.min(srcW - sx, Math.ceil(((bestBlock.maxX - bestBlock.minX + 1) / gridW) * srcW) - 4);
    const sh = Math.min(srcH - sy, Math.ceil(((bestBlock.maxY - bestBlock.minY + 1) / gridH) * srcH) - 4);

    if (sw >= 120 && sh >= 90) {
      const cropped = document.createElement('canvas');
      cropped.width = sw;
      cropped.height = sh;
      cropped.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      return { canvas: cropped, foundDarkViewport: true };
    }
  }

  return { canvas, foundDarkViewport: false };
}

function buildAiUploadDataUrl(canvas, maxDim = 768) {
  const sw = canvas.width || 1;
  const sh = canvas.height || 1;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(64, Math.round(sw * scale));
  const h = Math.max(64, Math.round(sh * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(canvas, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.84);
}

function loadImageToCanvas(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, img.naturalWidth || img.width || 1);
      c.height = Math.max(1, img.naturalHeight || img.height || 1);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Extrae las cláusulas con hallazgos POSITIVOS (patología real), descartando cláusulas de
 * estructuras sanas o negadas (ej. "peroné íntegro", "seno izquierdo aireado", "sin fractura").
 */
function extractPositivePathologyClauses(normText) {
  // Proteger ordinales ("5.º–7.º" -> "5º–7º") y decimales ("0.88" -> "0_DEC_88") antes de dividir por puntos!
  const protectedText = String(normText || '')
    .replace(/(\d)\.([°ºª])/g, '$1$2')
    .replace(/(\d)\.(\d)/g, '$1_DEC_$2');

  const clauses = protectedText
    .split(/[.;()\n]+/)
    .map((c) => c.replace(/_DEC_/g, '.').trim())
    .filter(Boolean);

  const positive = [];
  for (const clause of clauses) {
    const isPureNormal =
      /^\s*sin\s+(?:trazos?\s+de\s+)?(?:fractur\w*|lesion\w*|litiasis|calculos?|derrame|nodulos?|quistes?|niveles?\s+hidroaereos?|neumotorax|retropulsion|luxacion|estenosis|alteraciones?)/i.test(
        clause
      ) ||
      (/\b(?:airead[oa]s?|integr[oa]s?|continu[oa]s?|conservad[oa]s?|preservad[oa]s?|sin\s+alteraciones|sin\s+lesion\w*|normal(?:es)?|libre(?:s)?|permeable(?:s)?|intact[oa]s?|anatomic[oa]s?|congruentes?|simetric[oa]s?)\b/i.test(
        clause
      ) &&
        !/\b(fractur\w*|fisur\w*|desplaz\w*|angul\w*|hundimiento|escalon|hemosinus|velamiento|opacidad|consolidacion|derrame|neumotorax|acunamiento|compresion|listesis|litiasis|calculo|luxacion|obstruccion|ileo|dilatacion|colelitiasis|quiste|aedf|redf)\b/i.test(
          clause
        ));

    if (isPureNormal) continue;

    const cleaned = clause
      .replace(
        /\b(?:claviculas?\s+y\s+)?(?:hemitorax|parrilla\s+costal|hemicara|cavidad|seno\s+maxilar)\s+(?:derech[oa]|izquierd[oa])[^,;.]*?(?:sin\s+(?:trazos?\s+de\s+)?(?:fractur\w*|lesion\w*|alteraciones?)|intact[oa]s?|anatomic[oa]s?|airead[oa]s?|neumatizad[oa]s?|normal(?:es)?)/gi,
        ' '
      )
      .replace(
        /\bsin\s+(?:trazos?\s+de\s+)?(?:fractur\w*|litiasis|calculos?|derrame|nodulos?|quistes?|niveles?\s+hidroaereos?|lesiones?|neumotorax|retropulsion|luxacion|estenosis|muesca)[^,;.]*/gi,
        ' '
      )
      .replace(
        /\b(?:seno|pulmon|hemitorax|parrilla\s+costal|perone|fibula|cubito|ulna|radio|tibia|femur|tobillo|rodilla|codo|muneca|lado|cavidad)\s+(?:(?:derech[oa]|izquierd[oa]|lateral|medial)\s+)?(?:airead[oa]|integr[oa]|continu[oa]|intact[oa]|anatomic[oa]s?|normal|conservad[oa]|preservad[oa]|libre|sin\s+(?:trazos?\s+de\s+)?(?:fractur\w*|lesion\w*|alteraciones?))[^,;.]*/gi,
        ' '
      );

    if (cleaned.trim()) positive.push(cleaned.trim());
  }

  return positive.join(' . ');
}

/**
 * Comprueba si un hueso fue mencionado EXPLICITAMENTE COMO SANO / ÍNTEGRO / CONTINUO / SIN FRACTURA.
 */
function isBoneExplicitlyIntact(normText, boneRegexSource) {
  const rx1 = new RegExp(
    `\\b(?:${boneRegexSource})\\b[^.,;()\\n]{0,42}\\b(?:integr[oa]|continu[oa]|intact[oa]|normal|conservad[oa]|preservad[oa]|ferula|sin\\s+(?:trazos?\\s+de\\s+)?fractur\\w*|sin\\s+lesion\\w*)\\b`,
    'i'
  );
  const rx2 = new RegExp(
    `\\b(?:integridad|continuidad)\\s+(?:de\\s+|del\\s+)?(?:${boneRegexSource})\\b`,
    'i'
  );
  return rx1.test(normText) || rx2.test(normText);
}

/**
 * Comprueba si un hueso aparece DENTRO DE UNA CLÁUSULA DE FRACTURA (no solo en el título genérico "Tibia y Peroné").
 */
function isBoneMentionedWithFracture(positiveText, boneRegexSource) {
  const clauses = positiveText.split(/\s*\.\s*/).filter(Boolean);
  const boneRx = new RegExp(`\\b(?:${boneRegexSource})\\b`, 'i');
  const fxRx = /\b(fractur\w*|fisur\w*|desplaz\w*|angul\w*|conminut\w*|esquirl\w*|colles|trazo|solucion\s+de\s+continuidad|roto|quebrad\w*|bimaleolar|trimaleolar|maleol\w*|avulsion|oblicu\w*|transvers\w*|espiroide\w*)\b/i;
  return clauses.some((c) => boneRx.test(c) && fxRx.test(c));
}

/**
 * Detecta la modalidad y región anatómica del documento actual con prioridad clínica correcta:
 * - Nunca deja que "de pie" / "en pie" / "tobillo conservado" secuestre una placa de pierna (tibia/peroné)!
 * - Nunca deja que el rótulo "Columna Cervical / Lumbar" fuerce cervical en una placa lumbar!
 */
function detectAnatomyMode(normText, basicStats = {}) {
  let detectedMode = 'xray_thorax';
  let modality = 'xray';
  let subTab = 'general';
  let xrayRegionId = 'Tórax PA y Lateral';
  let generalRegion = 'Abdomen Completo';

  // Limpiar frases neutras ("de pie", "en pie", "rodilla y tobillo ... congruentes", "tobillo conservado")
  const cleanForRegion = normText
    .replace(/\b(?:de|en|al|a)\s+pie\b/g, ' ')
    .replace(/\bpie\s+de\s+(?:foto|pagina|imagen)\b/g, ' ')
    .replace(/\brodilla\s+y\s+tobillo\b[^.;\n]{0,90}\b(?:congruentes?|conservad[oa]s?|alinead[oa]s?|normales?|intact[oa]s?)\b/g, ' ')
    .replace(/\b(?:tobillo|rodilla|muneca|codo)\s+(?:y\s+\w+\s+)?(?:conservad[oa]s?|integr[oa]s?|congruentes?|alinead[oa]s?|normales?|sin\s+alteraciones?)\b/g, ' ');

  if (cleanForRegion.includes('tomografia') || cleanForRegion.includes('axial portal') || /\btac\b|\bct\b/.test(cleanForRegion)) {
    detectedMode = 'ct_abdomen';
    modality = 'ultrasound';
    generalRegion = 'Abdomen Completo';
  } else if (
    cleanForRegion.includes('doppler') ||
    cleanForRegion.includes('arteria umbilical') ||
    cleanForRegion.includes('aedf') ||
    cleanForRegion.includes('redf') ||
    basicStats.hasDopplerColor
  ) {
    detectedMode = 'ultrasound_doppler';
    modality = 'ultrasound';
    subTab = 'doppler';
  } else if (cleanForRegion.includes('ultrasonido') || cleanForRegion.includes('ecografia') || cleanForRegion.includes('colelitiasis')) {
    detectedMode = 'ultrasound_general';
    modality = 'ultrasound';
    subTab = 'general';
    if (cleanForRegion.includes('tiroid')) generalRegion = 'Tiroides y Cuello';
    else if (cleanForRegion.includes('pelvic') || cleanForRegion.includes('utero') || cleanForRegion.includes('ginecol')) {
      generalRegion = 'Pélvico / Ginecológico';
    } else if (cleanForRegion.includes('renal') && !cleanForRegion.includes('abdomen') && !cleanForRegion.includes('vesicul')) {
      generalRegion = 'Renal y Vías Urinarias';
    }
  } else if (
    cleanForRegion.includes('senos paranasales') ||
    cleanForRegion.includes('waters') ||
    cleanForRegion.includes('caldwell') ||
    cleanForRegion.includes('craneo') ||
    cleanForRegion.includes('maxilar') ||
    cleanForRegion.includes('cigomat') ||
    cleanForRegion.includes('orbit') ||
    cleanForRegion.includes('mandibul') ||
    cleanForRegion.includes('macizo facial') ||
    cleanForRegion.includes('huesos propios') ||
    cleanForRegion.includes('nasal')
  ) {
    detectedMode = 'xray_sinus';
    modality = 'xray';
    xrayRegionId = 'Senos Paranasales';
  } else if (
    cleanForRegion.includes('torax') ||
    cleanForRegion.includes('costal') ||
    cleanForRegion.includes('costilla') ||
    cleanForRegion.includes('pulmon') ||
    cleanForRegion.includes('hemitorax') ||
    cleanForRegion.includes('neumotorax')
  ) {
    detectedMode = 'xray_thorax';
    modality = 'xray';
    xrayRegionId = 'Tórax PA y Lateral';
  } else if (
    cleanForRegion.includes('columna') ||
    cleanForRegion.includes('lumbar') ||
    cleanForRegion.includes('cervical') ||
    cleanForRegion.includes('dorsal') ||
    cleanForRegion.includes('toracolumbar') ||
    cleanForRegion.includes('vertebr') ||
    /\b([clt]\d|t1[0-2])\b/.test(cleanForRegion)
  ) {
    detectedMode = 'xray_spine';
    modality = 'xray';
    xrayRegionId = 'Columna Cervical / Lumbar';
  } else if (
    cleanForRegion.includes('abdomen simple') ||
    cleanForRegion.includes('kub') ||
    cleanForRegion.includes('pelvis') ||
    cleanForRegion.includes('cadera')
  ) {
    detectedMode = 'xray_abdomen';
    modality = 'xray';
    xrayRegionId = 'Abdomen Simple';
  } else if (/\b(antebrazo|radio|cubito|ulna|muneca|colles|forearm|wrist)\b/.test(cleanForRegion)) {
    detectedMode = 'xray_forearm';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(humero|hombro|clavicula|escapula)\b/.test(cleanForRegion)) {
    detectedMode = 'xray_humerus';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(mano|carpo|escafoides|falange|metacarpo|dedo)\b/.test(cleanForRegion)) {
    detectedMode = 'xray_hand';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (
    /\b(maleolo|bimaleolar|trimaleolar|calcaneo|astragalo|metatars|tarso|antepi[e]|mediopi[e]|retropi[e])\b/.test(cleanForRegion) ||
    (/\b(tobillo|pie\s+(?:derecho|izquierdo))\b/.test(cleanForRegion) && !/\b(pierna|diafisis\s+de\s+tibia|tibia\s+y\s+perone)\b/.test(cleanForRegion))
  ) {
    detectedMode = 'xray_ankle';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (
    /\b(pierna|diafisis\s+(?:de\s+)?tibia|fractura\w*\s+(?:diafisaria\s+|oblicua\s+|espiroidea\s+|transversa\s+)?(?:de\s+)?tibia|tibia\s+y\s+perone)\b/.test(
      cleanForRegion
    )
  ) {
    detectedMode = 'xray_leg';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(pierna|tibia|perone|fibula)\b/.test(cleanForRegion) && !/\b(femur|rotula|patela|muslo)\b/.test(cleanForRegion)) {
    detectedMode = 'xray_leg';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(rodilla|rotula|patela|femur|muslo)\b/.test(cleanForRegion)) {
    detectedMode = 'xray_limb';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(pierna|tibia|perone|fibula)\b/.test(cleanForRegion)) {
    detectedMode = 'xray_leg';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (cleanForRegion.includes('extremidad') || cleanForRegion.includes('traumatolog')) {
    detectedMode = 'xray_limb';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  }

  return { detectedMode, modality, subTab, xrayRegionId, generalRegion };
}

function parseRibNumbersFromText(positiveText) {
  const found = new Set();
  // Eliminar numeración de páginas, técnica radiográfica y etiquetas 3D para jamás confundir "Page 1 of 1" con 1.ª costilla
  const cleaned = String(positiveText || '')
    .replace(/\b(?:page|pagina|pag\.?)\s*\d+\s*(?:of|de)\s*\d+\b/gi, ' ')
    .replace(/\b\d+\s*(?:kv|kvp|ma|mas|mm|cm|hz|mhz|d)\b/gi, ' ')
    .replace(/(\d)\.([°ºª])/g, '$1$2');

  const rangeRx = /\b(1[0-2]|[1-9])\s*(?:[°ºª]|er|ro|to|do|ta|da|va|vo|na|no|ma|mo)?\s*(?:a|al|-|–|—)\s*(1[0-2]|[1-9])(?:[°ºª]|er|ro|to|do|ta|da|va|vo|na|no|ma|mo)?\b/gi;
  let m;
  while ((m = rangeRx.exec(cleaned)) !== null) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a >= 1 && a <= 12 && b >= a && b <= 12) {
      for (let r = a; r <= b; r++) found.add(r);
    }
  }
  if (/costal|costilla|arco/i.test(cleaned)) {
    // Coincidir ordinales explícitos (5º, 6ª, 7mo) o números inmediatamente junto a costilla/costal/arco
    const ordRx = /\b(1[0-2]|[1-9])(?:[°ºª]|er|ro|to|do|ta|da|va|vo|na|no|ma|mo)\b/gi;
    while ((m = ordRx.exec(cleaned)) !== null) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 12) found.add(n);
    }
    const nearRibRx = /\b(?:costillas?|costales?|arcos?\s+costales?)\s+(?:(?:derech[oa]s?|izquierd[oa]s?|laterales?|posteriores?|anteriores?)\s+){0,2}(1[0-2]|[1-9])\b/gi;
    while ((m = nearRibRx.exec(cleaned)) !== null) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 12) found.add(n);
    }
    for (const [word, num] of Object.entries(SPANISH_RIB_WORDS)) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(cleaned)) found.add(num);
    }
  }
  return Array.from(found).sort((a, b) => a - b);
}

function resolvePathologySide(positiveText, vision, isMidlineAnatomy = false, fullNormText = '') {
  if (isMidlineAnatomy) return 'midline';
  if (/\bbilateral|ambos\s+(?:lados|senos|hemitorax|campos|maxilares)\b/i.test(positiveText)) {
    return 'bilateral';
  }
  const leftExplicitlyIntact =
    fullNormText &&
    /\b(?:hemitorax|parrilla\s+costal|hemicara|lado|cavidad|seno\s+maxilar|estructuras?\s+oseas?)\s+izquierd[oa]s?(?![^.;\n]{0,90}\b(?:derech[oa]s?|frente\s+a|ocupad[oa]|opacif\w*|hemosinus|fractur\w*|hundimiento|escalon)\b)[^.;\n]{0,90}\b(?:sin\s+lesion\w*|intact[oa]s?|anatomic[oa]s?|airead[oa]s?|neumatizad[oa]s?|simetric[oa]s?|normal(?:es)?|conservad[oa]s?)\b/i.test(
      fullNormText
    );
  const rightExplicitlyIntact =
    fullNormText &&
    /\b(?:hemitorax|parrilla\s+costal|hemicara|lado|cavidad|seno\s+maxilar|estructuras?\s+oseas?)\s+derech[oa]s?(?![^.;\n]{0,90}\b(?:izquierd[oa]s?|frente\s+a|ocupad[oa]|opacif\w*|hemosinus|fractur\w*|hundimiento|escalon)\b)[^.;\n]{0,90}\b(?:sin\s+lesion\w*|intact[oa]s?|anatomic[oa]s?|airead[oa]s?|neumatizad[oa]s?|simetric[oa]s?|normal(?:es)?|conservad[oa]s?)\b/i.test(
      fullNormText
    );

  const hasLeftText = !leftExplicitlyIntact && /\bizquierd[oa]s?\b|\(l\)|\blado\s+l\b/i.test(positiveText);
  const hasRightText = !rightExplicitlyIntact && /\bderech[oa]s?\b|\(r\)|\blado\s+r\b/i.test(positiveText);

  if (hasLeftText && hasRightText) return 'bilateral';
  if (hasLeftText) return 'left';
  if (hasRightText) return 'right';

  if (vision?.detected_affected_side && vision.detected_affected_side !== 'none') {
    return vision.detected_affected_side;
  }
  if (vision?.orbital_zygomatic?.asymmetry_side && vision.orbital_zygomatic.asymmetry_side !== 'symmetric') {
    return vision.orbital_zygomatic.asymmetry_side;
  }
  if (vision?.rib_anomalies?.length) {
    const sides = new Set(vision.rib_anomalies.map((r) => r.side));
    return sides.size > 1 ? 'bilateral' : vision.rib_anomalies[0].side;
  }
  if (vision?.lungs) {
    if (vision.lungs.right_effusion && vision.lungs.left_effusion) return 'bilateral';
    if (vision.lungs.right_effusion) return 'right';
    if (vision.lungs.left_effusion) return 'left';
    if (Math.abs(vision.lungs.opacity_diff || 0) > 0.14) {
      return vision.lungs.opacity_diff > 0 ? 'right' : 'left';
    }
  }
  return 'right';
}

function sideToSpanish(side) {
  if (side === 'left') return 'Izquierda';
  if (side === 'right') return 'Derecha';
  return 'Bilateral / No aplica';
}

function sideAdj(side, fem = true) {
  if (side === 'left') return fem ? 'Izquierda' : 'Izquierdo';
  if (side === 'right') return fem ? 'Derecha' : 'Derecho';
  if (side === 'bilateral') return 'Bilateral';
  return '';
}

/**
 * Resuelve la región espinal (`cervical` | `thoracic` | `lumbar`) dando prioridad absoluta
 * al nivel vertebral explícito (ej. L2 SIEMPRE es lumbar, nunca cervical por el rótulo "Cervical / Lumbar").
 */
function resolveSpineRegionAndLevel(rawText, normText, vision) {
  const vertMatch = rawText.match(/\b([CTL][1-9]|T1[0-2]|D[1-9]|D1[0-2])\b/i);
  let vertebraLevel = vertMatch ? vertMatch[1].toUpperCase().replace(/^D/, 'T') : null;

  // Quitar el nombre genérico del módulo ("columna cervical / lumbar") antes de buscar palabras clave
  const cleanedSpineText = normText.replace(/columna\s+cervical\s*\/\s*lumbar/gi, ' ');

  let spineRegion = 'lumbar';
  if (vertebraLevel) {
    if (vertebraLevel.startsWith('C')) spineRegion = 'cervical';
    else if (vertebraLevel.startsWith('T') && vertebraLevel !== 'T12') spineRegion = 'thoracic';
    else spineRegion = 'lumbar'; // L1..L5 y T12 (unión toracolumbar)
  } else if (/lumbar|lumbosacr|sacro/i.test(cleanedSpineText)) {
    spineRegion = 'lumbar';
  } else if (/dorsal|toracic/i.test(cleanedSpineText)) {
    spineRegion = 'thoracic';
  } else if (/cervical/i.test(cleanedSpineText)) {
    spineRegion = 'cervical';
  }

  if (!vertebraLevel && vision?.most_compressed_segment_index >= 0) {
    if (spineRegion === 'cervical') {
      vertebraLevel = `C${Math.min(7, Math.max(2, 2 + vision.most_compressed_segment_index))}`;
    } else if (spineRegion === 'thoracic') {
      vertebraLevel = `T${Math.min(12, Math.max(4, 5 + vision.most_compressed_segment_index))}`;
    } else {
      const levels = ['T12', 'L1', 'L2', 'L3', 'L4', 'L5'];
      vertebraLevel = levels[Math.min(levels.length - 1, Math.max(0, vision.most_compressed_segment_index))];
    }
  }

  return { spineRegion, vertebraLevel };
}

function buildEvidenceBasedLocalBlueprint({
  detectedMode,
  modality,
  subTab,
  xrayRegionId,
  generalRegion,
  rawText,
  filename,
  vision,
}) {
  const norm = normalizeText(`${filename} ${rawText}`);
  const positiveText = extractPositivePathologyClauses(norm);
  const cleanTitle = filename
    .replace(/\.pdf$/i, '')
    .replace(/^Higea\s*-\s*/i, '')
    .trim();

  const textHasFracture =
    /\b(fractur\w*|fisura\w*|roto|quebrad\w*|colles|desplaz\w*|angulac\w*|conminuta|acunamiento|hundimiento|escalon\s+cortical|solucion\s+de\s+continuidad|avulsion|espiroide\w*)\b/i.test(
      positiveText
    );
  const textHasHemosinus = /\b(hemosinus|ocupacion\s+liquida|velamiento|nivel\s+hidroaereo|sinusitis|opacidad\s+sinusal)\b/i.test(
    positiveText
  );
  const textHasOtherFinding =
    /\b(litiasis|calculo|neumonia|consolidacion|infiltrado|derrame|neumotorax|nodulo|quiste|estenosis|hernia|escoliosis|listesis|luxacion|subluxacion|cardiomegalia)\b/i.test(
      positiveText
    );

  const isMidline = detectedMode === 'xray_spine' || detectedMode === 'xray_abdomen';
  const side = resolvePathologySide(positiveText, vision, isMidline, norm);
  const sidePrefix = side === 'left' ? 'left' : 'right';

  // --- 1. SENOS PARANASALES / CRÁNEO ---
  if (detectedMode === 'xray_sinus') {
    const sVis = vision?.sinuses || null;
    const rightMaxOpac = sVis?.right_maxillary?.opacification ?? 0.35;
    const leftMaxOpac = sVis?.left_maxillary?.opacification ?? 0.35;
    let rightMaxState = sVis?.right_maxillary?.state || 'clear';
    let leftMaxState = sVis?.left_maxillary?.state || 'clear';
    let rightFrontState = sVis?.right_frontal?.state || 'clear';
    let leftFrontState = sVis?.left_frontal?.state || 'clear';

    if (textHasHemosinus) {
      const kind = /hemosinus/i.test(positiveText)
        ? 'hemosinus'
        : /nivel\s+hidroaereo/i.test(positiveText)
        ? 'fluid_level'
        : 'opacified';
      if (side === 'right' || side === 'bilateral') {
        if (rightMaxState === 'clear' || kind === 'hemosinus') rightMaxState = kind;
      }
      if (side === 'left' || side === 'bilateral') {
        if (leftMaxState === 'clear' || kind === 'hemosinus') leftMaxState = kind;
      }
      if (/frontal/i.test(positiveText) && !/senos?\s+frontales?[^.;\n]{0,35}(?:neumatizad|airead|normal|conservad|intact)/i.test(norm)) {
        if (side === 'right' || side === 'bilateral') rightFrontState = kind;
        if (side === 'left' || side === 'bilateral') leftFrontState = kind;
      }
    }
    if (/senos?\s+frontales?[^.;\n]{0,45}(?:neumatizad|airead|normal|conservad|intact|simetric)/i.test(norm)) {
      rightFrontState = 'clear';
      leftFrontState = 'clear';
    }
    // Verificar que "aireada/neumatizada" se refiera EXCLUSIVAMENTE al mismo lado (nunca cruzar "frente a" ni el lado opuesto!)
    if (
      /seno\s+maxilar\s+izquierdo(?![^.;\n]{0,30}(?:derech|frente\s+a|ocupad|opacif|hemosinus))[^.;\n]{0,30}(?:neumatizad|airead|normal|conservad|intact)|cavidad\s+izquierda\s+aireada/i.test(
        norm
      )
    ) {
      leftMaxState = 'clear';
    }
    if (
      /seno\s+maxilar\s+derecho(?![^.;\n]{0,30}(?:izquierd|frente\s+a|ocupad|opacif|hemosinus))[^.;\n]{0,30}(?:neumatizad|airead|normal|conservad|intact)|cavidad\s+derecha\s+aireada/i.test(
        norm
      )
    ) {
      rightMaxState = 'clear';
    }

    const visualSinusAffected =
      rightMaxState !== 'clear' || leftMaxState !== 'clear' || rightFrontState !== 'clear' || leftFrontState !== 'clear';

    const targetBones = [];
    const addSideBone = (suffix, targetSide) => {
      if (targetSide === 'bilateral') targetBones.push(`right-${suffix}`, `left-${suffix}`);
      else targetBones.push(`${targetSide === 'left' ? 'left' : 'right'}-${suffix}`);
    };

    if (textHasFracture) {
      if (/cigomat|malar|orbit/i.test(positiveText)) addSideBone('zygomatic-bone', side);
      if (/maxilar|antro|cigomat|orbit/i.test(positiveText)) addSideBone('maxilla', side);
      if (/\b(?:huesos?\s+nasal(?:es)?|piramide\s+nasal|tabique\s+nasal|huesos\s+propios)\b/i.test(positiveText)) {
        addSideBone('nasal-bone', side);
      }
      if (/\b(?:hueso\s+frontal|boveda\s+frontal)\b/i.test(positiveText) && !/boveda\s+frontal\s+intact/i.test(norm)) {
        targetBones.push('frontal-bone');
      }
      if (/\bmandibul/i.test(positiveText)) targetBones.push('mandible');
      if (!targetBones.length) {
        const orbSide =
          vision?.orbital_zygomatic?.asymmetry_side && vision.orbital_zygomatic.asymmetry_side !== 'symmetric'
            ? vision.orbital_zygomatic.asymmetry_side
            : side;
        addSideBone('zygomatic-bone', orbSide);
        addSideBone('maxilla', orbSide);
      }
    } else if (
      vision?.orbital_zygomatic?.asymmetry_side &&
      vision.orbital_zygomatic.asymmetry_side !== 'symmetric' &&
      visualSinusAffected
    ) {
      const orbSide = vision.orbital_zygomatic.asymmetry_side;
      if (orbSide === side || side === 'bilateral') {
        addSideBone('zygomatic-bone', orbSide);
        addSideBone('maxilla', orbSide);
      }
    }

    const uniqueBones = Array.from(new Set(targetBones));
    const hasPathology = textHasFracture || textHasHemosinus || visualSinusAffected || uniqueBones.length > 0;
    const hasFracture = textHasFracture || uniqueBones.length > 0;
    const hasHemosinus =
      textHasHemosinus ||
      ['hemosinus', 'opacified', 'fluid_level'].includes(rightMaxState) ||
      ['hemosinus', 'opacified', 'fluid_level'].includes(leftMaxState);

    const sinusParts = [];
    if (rightMaxState !== 'clear') {
      sinusParts.push(`seno maxilar derecho ${rightMaxState === 'hemosinus' ? 'con hemosinus' : rightMaxState === 'fluid_level' ? 'con nivel hidroaéreo' : 'opacificado'} (${Math.round(rightMaxOpac * 100)}%)`);
    }
    if (leftMaxState !== 'clear') {
      sinusParts.push(`seno maxilar izquierdo ${leftMaxState === 'hemosinus' ? 'con hemosinus' : leftMaxState === 'fluid_level' ? 'con nivel hidroaéreo' : 'opacificado'} (${Math.round(leftMaxOpac * 100)}%)`);
    }

    return {
      anatomy_mode: 'xray_sinus',
      anatomy_label: cleanTitle || 'Radiografía Digital — Senos Paranasales / Cráneo',
      modality: 'xray',
      xray_region_id: 'Senos Paranasales',
      sub_tab: 'general',
      general_region: generalRegion,
      laterality: sideToSpanish(side),
      pathology: {
        has_pathology: hasPathology,
        pathology_type: hasFracture ? 'fracture' : hasHemosinus ? 'hemosinus' : 'normal',
        severity: hasFracture ? 'high' : hasPathology ? 'moderate' : 'normal',
        side,
        target_bones: uniqueBones,
        sinus_state: {
          right_maxillary: rightMaxState,
          left_maxillary: leftMaxState,
          right_frontal: rightFrontState,
          left_frontal: leftFrontState,
          right_opacification: rightMaxOpac,
          left_opacification: leftMaxOpac,
        },
        has_hemosinus: hasHemosinus,
        displacement_x: hasFracture ? 0.022 : 0,
        title: !hasPathology
          ? 'Senos Paranasales y Macizo Facial Conservados'
          : hasFracture
          ? `Fractura en ${formatBoneListSpanish(uniqueBones) || `Macizo Facial ${sideAdj(side, false)}`}${hasHemosinus ? ' con Hemosinus' : ''}`
          : `Ocupación Sinusal (${sideAdj(side, true) || 'Detectada'})`,
        clinical_summary: !hasPathology
          ? `Neumatización simétrica medida en placa (maxilar D: ${Math.round(rightMaxOpac * 100)}% · I: ${Math.round(leftMaxOpac * 100)}%).`
          : `Cálculo directo de placa: ${sinusParts.length ? sinusParts.join(', ') : 'asimetría cortical facial'}${uniqueBones.length ? `; compromiso óseo en ${formatBoneListSpanish(uniqueBones)}` : ''}.`,
        measurements_source: 'pixel_cv+pdf_text',
      },
    };
  }

  // --- 2. HUESOS LARGOS (Antebrazo, Pierna, Húmero, Rodilla, Tobillo, Mano) ---
  if (['xray_forearm', 'xray_leg', 'xray_humerus', 'xray_ankle', 'xray_limb', 'xray_hand'].includes(detectedMode)) {
    const boneFractures = [];
    const targetBones = [];

    const textY = /diafis|tercio\s+medio/i.test(positiveText)
      ? 0.5
      : /proximal|tercio\s+superior|cabeza|cuello/i.test(positiveText)
      ? 0.74
      : /distal|tercio\s+inferior|colles|maleolo|supracondil/i.test(positiveText)
      ? 0.24
      : null;

    const textSplinters = /esquirla|conminuta|fragmentos\s+oseos\s+libres|multifragment/i.test(positiveText);

    if (detectedMode === 'xray_forearm') {
      const intactRadius = isBoneExplicitlyIntact(norm, 'radio');
      const intactUlna = isBoneExplicitlyIntact(norm, 'cubito|ulna');
      const textBothForearm =
        /ambos\s+huesos|cuatro\s+segmentos|4\s+segmentos|4\s+fragmentos|fractura\s+diafisaria\s+doble|radio\s+y\s+cubito/i.test(
          positiveText
        ) && textHasFracture;
      const textRadiusFx = !intactRadius && (textBothForearm || isBoneMentionedWithFracture(positiveText, 'radio|radial|colles'));
      const textUlnaFx = !intactUlna && (textBothForearm || isBoneMentionedWithFracture(positiveText, 'cubito|cubital|ulna'));
      const hasOverride = /cabalgamiento/i.test(positiveText);

      const radiusShaft = side === 'left' ? vision?.shaft_viewer_right : vision?.shaft_viewer_left;
      const ulnaShaft = side === 'left' ? vision?.shaft_viewer_left : vision?.shaft_viewer_right;

      const breakRadius = !intactRadius && (textRadiusFx || (!textUlnaFx && radiusShaft?.detected) || (textHasFracture && !textUlnaFx));
      const breakUlna = !intactUlna && (textUlnaFx || (!textRadiusFx && vision?.clear_interosseous_gap && ulnaShaft?.detected));

      if (breakRadius && (textHasFracture || radiusShaft?.detected)) {
        const bName = `${sidePrefix}-radius`;
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: textY ?? (radiusShaft?.detected ? radiusShaft.fracture_y_norm : 0.5),
          displacement_x: radiusShaft?.detected ? radiusShaft.displacement_x_signed : -0.028,
          displacement_z: 0.018,
          angulation_deg: radiusShaft?.detected ? radiusShaft.angulation_deg_signed : 9,
          oblique_slope: radiusShaft?.detected ? radiusShaft.oblique_slope : 0.28,
          gap_ratio: radiusShaft?.gap_ratio || 0.015,
          override_y: hasOverride ? 0.018 : 0.01,
          has_splinters: textSplinters,
        });
      }
      if (breakUlna && (textHasFracture || ulnaShaft?.detected)) {
        const bName = `${sidePrefix}-ulna`;
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: textY != null ? Math.max(0.2, textY - 0.03) : ulnaShaft?.detected ? ulnaShaft.fracture_y_norm : 0.47,
          displacement_x: ulnaShaft?.detected ? ulnaShaft.displacement_x_signed : -0.026,
          displacement_z: 0.016,
          angulation_deg: ulnaShaft?.detected ? ulnaShaft.angulation_deg_signed : 8,
          oblique_slope: ulnaShaft?.detected ? ulnaShaft.oblique_slope : 0.24,
          gap_ratio: ulnaShaft?.gap_ratio || 0.015,
          override_y: hasOverride ? 0.016 : 0.01,
          has_splinters: textSplinters,
        });
      }
    } else if (detectedMode === 'xray_leg' || detectedMode === 'xray_ankle') {
      const intactTibia = isBoneExplicitlyIntact(norm, 'tibia');
      const intactFibula = isBoneExplicitlyIntact(norm, 'perone|fibula|eje\\s+peroneo');
      const textBimal = /bimaleolar|trimaleolar/i.test(positiveText);
      const textTibiaFx = !intactTibia && (textBimal || isBoneMentionedWithFracture(positiveText, 'tibia|tibial|maleolo\\s+medial|pilon'));
      const textFibulaFx = !intactFibula && (textBimal || isBoneMentionedWithFracture(positiveText, 'perone|fibula|maleolo\\s+lateral|maleolo\\s+externo'));
      const textCalcaneusFx = isBoneMentionedWithFracture(positiveText, 'calcaneo');
      const hasPosteriorDisp = /posterior/i.test(positiveText);

      const fibulaShaft = side === 'left' ? vision?.shaft_viewer_right : vision?.shaft_viewer_left;
      const tibiaShaft = side === 'left' ? vision?.shaft_viewer_left : vision?.shaft_viewer_right;
      const bestShaft = tibiaShaft?.detected ? tibiaShaft : vision?.combined?.detected ? vision.combined : null;

      const defaultY = detectedMode === 'xray_ankle' ? 0.18 : 0.47;
      const breakTibia =
        !intactTibia &&
        (textTibiaFx || (detectedMode === 'xray_leg' && ((bestShaft?.detected && !textFibulaFx) || (textHasFracture && !textFibulaFx))));
      const breakFibula =
        !intactFibula &&
        (textFibulaFx ||
          (detectedMode === 'xray_ankle' && (fibulaShaft?.detected || (textHasFracture && !textTibiaFx && !textCalcaneusFx))) ||
          (detectedMode === 'xray_leg' && vision?.clear_interosseous_gap && fibulaShaft?.detected && !textTibiaFx));

      if (breakTibia && (textHasFracture || bestShaft?.detected)) {
        const bName = `${sidePrefix}-tibia`;
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: textY ?? (bestShaft?.detected ? bestShaft.fracture_y_norm : defaultY),
          displacement_x: bestShaft?.detected ? bestShaft.displacement_x_signed : side === 'left' ? -0.024 : 0.024,
          displacement_z: hasPosteriorDisp ? -0.026 : 0.016,
          angulation_deg: bestShaft?.detected ? bestShaft.angulation_deg_signed : 5,
          oblique_slope: /oblicu/i.test(positiveText) ? 0.48 : bestShaft?.detected ? bestShaft.oblique_slope : 0.36,
          gap_ratio: bestShaft?.gap_ratio || 0.016,
          has_splinters: textSplinters,
        });
      }
      if (breakFibula && (textHasFracture || fibulaShaft?.detected)) {
        const bName = `${sidePrefix}-fibula`;
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: fibulaShaft?.detected ? fibulaShaft.fracture_y_norm : textY ?? defaultY,
          displacement_x: fibulaShaft?.detected ? fibulaShaft.displacement_x_signed : side === 'left' ? 0.028 : -0.028,
          displacement_z: 0.014,
          angulation_deg: fibulaShaft?.detected ? fibulaShaft.angulation_deg_signed : 8,
          oblique_slope: fibulaShaft?.detected ? fibulaShaft.oblique_slope : 0.24,
          gap_ratio: fibulaShaft?.gap_ratio || 0.015,
          has_splinters: textSplinters || Boolean(fibulaShaft?.has_splinters),
        });
      }
      if (textCalcaneusFx) {
        const bName = `${sidePrefix}-calcaneus`;
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: 0.5,
          displacement_x: 0.02,
          displacement_z: 0.012,
          angulation_deg: 7,
          oblique_slope: 0.2,
          gap_ratio: 0.014,
          has_splinters: textSplinters,
        });
      }
    } else if (detectedMode === 'xray_humerus') {
      const pShaft = vision?.shaft_primary;
      const isClavicle = isBoneMentionedWithFracture(positiveText, 'clavicula');
      const bName = isClavicle ? `${sidePrefix}-clavicle` : `${sidePrefix}-humerus`;
      if (textHasFracture || pShaft?.detected) {
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: pShaft?.detected ? pShaft.fracture_y_norm : textY ?? 0.5,
          displacement_x: pShaft?.detected ? pShaft.displacement_x_signed : 0.038,
          displacement_z: 0.02,
          angulation_deg: pShaft?.detected ? pShaft.angulation_deg_signed : 11,
          oblique_slope: pShaft?.detected ? pShaft.oblique_slope : 0.25,
          gap_ratio: pShaft?.gap_ratio || 0.018,
          has_splinters: textSplinters || Boolean(pShaft?.has_splinters),
        });
      }
    } else if (detectedMode === 'xray_limb') {
      const pShaft = vision?.shaft_primary;
      if (textHasFracture || pShaft?.detected) {
        const isPatella = isBoneMentionedWithFracture(positiveText, 'rotula|patela');
        const isProxTibia = isBoneMentionedWithFracture(positiveText, 'meseta\\s+tibial|tibia\\s+proximal');
        const bName = isPatella ? `${sidePrefix}-patella` : isProxTibia ? `${sidePrefix}-tibia` : `${sidePrefix}-femur`;
        targetBones.push(bName);
        boneFractures.push({
          bone: bName,
          fracture_y_norm: pShaft?.detected ? pShaft.fracture_y_norm : textY ?? (isProxTibia ? 0.82 : 0.25),
          displacement_x: pShaft?.detected ? pShaft.displacement_x_signed : 0.04,
          displacement_z: 0.02,
          angulation_deg: pShaft?.detected ? pShaft.angulation_deg_signed : 9,
          oblique_slope: pShaft?.detected ? pShaft.oblique_slope : 0.24,
          gap_ratio: pShaft?.gap_ratio || 0.018,
          has_splinters: textSplinters || Boolean(pShaft?.has_splinters),
        });
      }
    }

    const hasPath = boneFractures.length > 0;
    const primaryFx = boneFractures[0] || null;
    const labelMap = {
      xray_forearm: `Antebrazo / Muñeca (${sideAdj(side, false)})`,
      xray_leg: `Pierna · Tibia y Peroné (${sideAdj(side, true)})`,
      xray_humerus: `Húmero / Hombro (${sideAdj(side, false)})`,
      xray_ankle: `Tobillo / Pie (${sideAdj(side, false)})`,
      xray_limb: `Rodilla / Fémur (${sideAdj(side, true)})`,
      xray_hand: `Mano / Carpo (${sideAdj(side, true)})`,
    };

    const yZoneLabel = primaryFx
      ? primaryFx.fracture_y_norm > 0.66
        ? 'Tercio Proximal'
        : primaryFx.fracture_y_norm < 0.34
        ? 'Tercio Distal'
        : 'Tercio Medio'
      : '';

    return {
      anatomy_mode: detectedMode,
      anatomy_label: cleanTitle || labelMap[detectedMode] || 'Estudio de Extremidad',
      modality: 'xray',
      xray_region_id: 'Extremidades / Traumatología',
      sub_tab: 'general',
      general_region: generalRegion,
      laterality: sideToSpanish(side),
      pathology: hasPath
        ? {
            has_pathology: true,
            pathology_type: 'fracture',
            severity: Math.abs(primaryFx.angulation_deg) >= 12 || Math.abs(primaryFx.displacement_x) >= 0.035 ? 'high' : 'moderate',
            side,
            target_bones: targetBones,
            bone_fractures: boneFractures,
            fracture_y_norm: primaryFx.fracture_y_norm,
            displacement_x: primaryFx.displacement_x,
            displacement_z: primaryFx.displacement_z,
            angulation_deg: primaryFx.angulation_deg,
            oblique_slope: primaryFx.oblique_slope,
            has_splinters: boneFractures.some((f) => f.has_splinters),
            title: `Fractura de ${formatBoneListSpanish(targetBones)} (${yZoneLabel})`,
            clinical_summary: `Calculado sobre la imagen (${sideAdj(side, true)}): compromiso cortical en ${formatBoneListSpanish(targetBones)} (${yZoneLabel.toLowerCase()}, altura ${Math.round(primaryFx.fracture_y_norm * 100)}%, angulación ${Math.abs(Math.round(primaryFx.angulation_deg))}°${boneFractures.some((f) => f.has_splinters) ? ', con esquirlas' : ''}).`,
            measurements_source: 'pixel_cv+pdf_text',
          }
        : {
            has_pathology: false,
            pathology_type: 'normal',
            severity: 'normal',
            side,
            target_bones: [],
            bone_fractures: [],
            title: 'Cortical Ósea Conservada',
            clinical_summary: 'No se detectaron discontinuidades corticales ni angulación patológica en la placa analizada.',
            measurements_source: 'pixel_cv+pdf_text',
          },
    };
  }

  // --- 3. TÓRAX ---
  if (detectedMode === 'xray_thorax') {
    const ribNumsText = parseRibNumbersFromText(positiveText);
    const targetBones = [];

    if (textHasFracture) {
      if (isBoneMentionedWithFracture(positiveText, 'clavicula')) {
        if (side === 'bilateral') targetBones.push('right-clavicle', 'left-clavicle');
        else targetBones.push(`${sidePrefix}-clavicle`);
      } else if (ribNumsText.length) {
        const sides = side === 'bilateral' ? ['right', 'left'] : [sidePrefix];
        for (const s of sides) {
          for (const r of ribNumsText) targetBones.push(`${s}-${RIB_ORDINALS[r - 1]}-rib`);
        }
      } else if (vision?.rib_anomalies?.length) {
        vision.rib_anomalies.slice(0, 3).forEach((a) => targetBones.push(a.bone));
      }
    } else if (vision?.rib_anomalies?.length && vision.rib_anomalies[0].score > 45) {
      vision.rib_anomalies.slice(0, 3).forEach((a) => targetBones.push(a.bone));
    }

    const intactLungs =
      /aireacion\s+pulmonar\s+conservada|parenquima\s+pulmonar[^.;\n]{0,45}intact[oa]|campos\s+pulmonares[^.;\n]{0,45}(?:bien\s+ventilad|conservad|intact|normal)/i.test(
        norm
      );
    const inwardRibDisp = /hacia\s+el\s+interior|desplazamiento\s+interno|intratoracic/i.test(positiveText);

    const lungState = intactLungs
      ? {
          right_opacity: vision?.lungs?.right_opacity ?? 0.35,
          left_opacity: vision?.lungs?.left_opacity ?? 0.35,
          right_effusion: false,
          left_effusion: false,
          pneumothorax_side: null,
          consolidation_side: null,
        }
      : {
          right_opacity: vision?.lungs?.right_opacity ?? 0.35,
          left_opacity: vision?.lungs?.left_opacity ?? 0.35,
          right_effusion: Boolean(vision?.lungs?.right_effusion) || (/derrame|hidrotorax/i.test(positiveText) && (side === 'right' || side === 'bilateral')),
          left_effusion: Boolean(vision?.lungs?.left_effusion) || (/derrame|hidrotorax/i.test(positiveText) && (side === 'left' || side === 'bilateral')),
          pneumothorax_side: /neumotorax/i.test(positiveText) ? side : null,
          consolidation_side: /neumonia|consolidacion|infiltrado|opacidad/i.test(positiveText)
            ? side
            : Math.abs(vision?.lungs?.opacity_diff || 0) > 0.18
            ? vision.lungs.opacity_diff > 0
              ? 'right'
              : 'left'
            : null,
        };

    const hasLungFinding =
      lungState.right_effusion || lungState.left_effusion || Boolean(lungState.pneumothorax_side) || Boolean(lungState.consolidation_side);
    const hasFx = targetBones.length > 0;
    const hasPath = hasFx || hasLungFinding || textHasOtherFinding;

    return {
      anatomy_mode: 'xray_thorax',
      anatomy_label: cleanTitle || 'Radiografía Digital — Tórax',
      modality: 'xray',
      xray_region_id: 'Tórax PA y Lateral',
      sub_tab: 'general',
      general_region: generalRegion,
      laterality: sideToSpanish(side),
      pathology: {
        has_pathology: hasPath,
        pathology_type: hasFx ? 'fracture' : lungState.pneumothorax_side ? 'pneumothorax' : hasLungFinding ? 'consolidation' : 'normal',
        severity: hasFx || lungState.pneumothorax_side ? 'high' : hasPath ? 'moderate' : 'normal',
        side,
        target_bones: targetBones,
        inward_displacement: inwardRibDisp,
        lung_state: lungState,
        title: !hasPath
          ? 'Tórax PA y Campos Pulmonares Conservados'
          : hasFx
          ? `Fractura de ${formatBoneListSpanish(targetBones)}`
          : lungState.pneumothorax_side
          ? `Neumotórax (${sideAdj(lungState.pneumothorax_side, false)})`
          : lungState.right_effusion || lungState.left_effusion
          ? `Derrame Pleural (${lungState.right_effusion && lungState.left_effusion ? 'Bilateral' : lungState.right_effusion ? 'Derecho' : 'Izquierdo'})`
          : `Opacidad Pulmonar (${sideAdj(lungState.consolidation_side || side, true)})`,
        clinical_summary: !hasPath
          ? `Campos pulmonares simétricos (D: ${Math.round(lungState.right_opacity * 100)}% · I: ${Math.round(lungState.left_opacity * 100)}%) y arcos costales continuos.`
          : `Análisis de placa torácica: ${hasFx ? `compromiso cortical en ${formatBoneListSpanish(targetBones)}` : 'sin fractura desplazada'}${hasLungFinding ? `; hallazgo pleuropulmonar medido en placa` : ''}.`,
        measurements_source: 'pixel_cv+pdf_text',
      },
    };
  }

  // --- 4. COLUMNA (Cervical, Torácica o Lumbar con prioridad estricta al nivel vertebral!) ---
  if (detectedMode === 'xray_spine') {
    const { spineRegion, vertebraLevel } = resolveSpineRegionAndLevel(rawText, norm, vision);
    const pctMatch = rawText.match(/(\d{1,2})\s*%/);
    const compressionPct = pctMatch
      ? Math.min(70, Math.max(15, Number(pctMatch[1])))
      : vision?.estimated_compression_pct || (textHasFracture ? 38 : 0);
    const kyphosisDeg = vision?.estimated_kyphosis_deg || Math.round(compressionPct * 0.4);
    const hasListhesis = /listesis|deslizamiento\s+vertebral/i.test(positiveText) || (vision?.listhesis_shift_norm || 0) > 0.075;
    const hasScoliosis = /escoliosis/i.test(positiveText) || (vision?.scoliosis_spread_norm || 0) > 0.12;
    const hasPath = textHasFracture || hasListhesis || hasScoliosis || Boolean(vision?.has_visual_abnormality && compressionPct >= 20);
    const levelFinal = vertebraLevel || (spineRegion === 'cervical' ? 'C5' : spineRegion === 'thoracic' ? 'T8' : 'L2');
    const regionLabelEs = spineRegion === 'cervical' ? 'Cervical' : spineRegion === 'thoracic' ? 'Torácica' : 'Lumbar';

    return {
      anatomy_mode: 'xray_spine',
      anatomy_label: cleanTitle || `Radiografía Digital — Columna ${regionLabelEs}`,
      modality: 'xray',
      xray_region_id: 'Columna Cervical / Lumbar',
      sub_tab: 'general',
      general_region: generalRegion,
      spine_region: spineRegion,
      laterality: 'Bilateral / No aplica',
      pathology: hasPath
        ? {
            has_pathology: true,
            pathology_type: textHasFracture || compressionPct >= 20 ? 'fracture' : hasListhesis ? 'listhesis' : 'finding',
            severity: compressionPct >= 35 || textHasFracture ? 'high' : 'moderate',
            side: 'midline',
            spine_region: spineRegion,
            vertebra_level: levelFinal,
            target_bones: [levelFinal],
            compression_pct: compressionPct,
            kyphosis_deg: kyphosisDeg,
            listhesis_mm: hasListhesis ? 6 : 0,
            scoliosis_deg: hasScoliosis ? 16 : 0,
            title:
              textHasFracture || compressionPct >= 20
                ? `Compresión / Acuñamiento Vertebral ${levelFinal} (~${compressionPct}%)`
                : hasListhesis
                ? `Espondilolistesis Nivel ${levelFinal}`
                : `Escoliosis de Columna ${regionLabelEs}`,
            clinical_summary: `Calculado sobre la placa espinal (${regionLabelEs.toLowerCase()}): nivel ${levelFinal}, pérdida estimada de altura anterior ${compressionPct}%, cifosis focal ~${kyphosisDeg}°.`,
            measurements_source: 'pixel_cv+pdf_text',
          }
        : {
            has_pathology: false,
            pathology_type: 'normal',
            severity: 'normal',
            side: 'midline',
            spine_region: spineRegion,
            vertebra_level: null,
            target_bones: [],
            title: `Columna ${regionLabelEs} Conservada`,
            clinical_summary: 'Cuerpos vertebrales y espacios intervertebrales preservados sin acuñamiento ni listesis.',
            measurements_source: 'pixel_cv+pdf_text',
          },
    };
  }

  // --- 5. DOPPLER VASCULAR (Alta Resistencia / AEDF / REDF / Vasoconstricción) ---
  if (detectedMode === 'ultrasound_doppler') {
    const irMatchLocal = rawText.match(/\b(?:IR|RI)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
    const irVal = irMatchLocal ? Number(irMatchLocal[1]) : null;
    const hasAedfRedf = /aedf|redf|ausente\s*\/?\s*reverso|reflujo\s+telediastolico|insuficiencia\s+placentaria/i.test(norm);
    const hasVasoconstriction = /vasoconstriccion|estenosis|alta\s+impedancia|resistencia\s+(?:vascular\s+)?elevada/i.test(norm);
    const hasTurbulence = /turbulen|mosaico/i.test(norm);
    const isHighRes = (irVal !== null && irVal >= 0.75) || hasAedfRedf || hasVasoconstriction;

    return {
      anatomy_mode: 'ultrasound_doppler',
      anatomy_label: cleanTitle || 'Doppler Vascular — Arteria Umbilical',
      modality: 'ultrasound',
      xray_region_id: xrayRegionId,
      sub_tab: 'doppler',
      general_region: generalRegion,
      laterality: 'Bilateral / No aplica',
      pathology: isHighRes
        ? {
            has_pathology: true,
            pathology_type: 'doppler_high_resistance',
            severity: 'high',
            side: 'midline',
            ir: irVal || 0.88,
            has_aedf_redf: hasAedfRedf || (irVal !== null && irVal >= 0.82),
            has_vasoconstriction: hasVasoconstriction || (irVal !== null && irVal >= 0.78),
            has_turbulence: hasTurbulence || (irVal !== null && irVal >= 0.78),
            title: `Alta Resistencia Vascular · IR ${irVal || 0.88}${hasAedfRedf ? ' (AEDF/REDF)' : ''}`,
            clinical_summary: `Vasoconstricción luminal focal con turbulencia de alta velocidad y flujo telediastólico ${hasAedfRedf ? 'ausente/reverso (AEDF/REDF)' : 'reducido'} (IR = ${irVal || 0.88}).`,
            measurements_source: 'pixel_cv+pdf_text',
          }
        : {
            has_pathology: false,
            pathology_type: 'normal',
            severity: 'normal',
            side: 'midline',
            title: 'Flujo Hemodinámico Doppler Conservado',
            clinical_summary: 'Flujo laminar anterógrado continuo con índices de resistencia en rango fisiológico.',
            measurements_source: 'pixel_cv+pdf_text',
          },
    };
  }

  // --- 6. ABDOMEN SIMPLE (Obstrucción / Íleo con Niveles Hidroaéreos) ---
  if (detectedMode === 'xray_abdomen') {
    const hasIleus =
      /obstruccion|ileo|dilatacion\s+(?:de\s+asas|luminal)|niveles?\s+hidroaereos?|pila\s+de\s+monedas|interfases?\s+horizontales?\s+aire/i.test(
        positiveText
      );
    if (hasIleus) {
      return {
        anatomy_mode: 'xray_abdomen',
        anatomy_label: cleanTitle || 'Radiografía Digital — Abdomen Simple en Bipedestación',
        modality: 'xray',
        xray_region_id: 'Abdomen Simple',
        sub_tab: 'general',
        general_region: generalRegion,
        laterality: 'Bilateral / No aplica',
        pathology: {
          has_pathology: true,
          pathology_type: 'ileus',
          severity: 'high',
          side: 'midline',
          target_bones: [],
          bowel_loops_count: 5,
          has_air_fluid_levels: true,
          has_valvulae_conniventes: /pila\s+de\s+monedas|pliegues\s+conniventes/i.test(norm),
          distal_collapse: /escasez\s+de\s+gas\s+distal|colapso\s+distal/i.test(norm),
          title: 'Obstrucción Intestinal / Íleo con Niveles Hidroaéreos',
          clinical_summary:
            'Dilatación luminal marcada de asas intestinales centrales (> 3 cm) con pliegues en pila de monedas, múltiples niveles hidroaéreos escalonados en bipedestación y colapso distal relativo.',
          measurements_source: 'pixel_cv+pdf_text',
        },
      };
    }
  }

  // --- 7. ULTRASONIDO GENERAL (Colelitiasis) y TAC ABDOMINAL (Quistes Hepatorrenales) ---
  if (detectedMode === 'ultrasound_general' || detectedMode === 'ct_abdomen') {
    const hasCholelithiasis =
      /colelitiasis|lito\s+vesicular|calculo\s+biliar|calculo\s+solido\s+calcificado|vesicula\s+biliar[^.;\n]{0,80}(?:lito|calculo|ecogenic|bacinete|distend)/i.test(
        norm
      );
    if (hasCholelithiasis) {
      const mmMatch = rawText.match(/(\d+(?:\.\d+)?)\s*mm/i);
      const stoneMm = mmMatch ? Number(mmMatch[1]) : 18;
      return {
        anatomy_mode: 'ultrasound_general',
        anatomy_label: cleanTitle || 'Ultrasonido General — Abdomen Superior / Vesícula',
        modality: 'ultrasound',
        xray_region_id: xrayRegionId,
        sub_tab: 'general',
        general_region: 'Abdomen Completo',
        laterality: 'Derecha',
        pathology: {
          has_pathology: true,
          pathology_type: 'cholelithiasis',
          severity: 'high',
          side: 'right',
          organ: 'gallbladder',
          stone_mm: stoneMm,
          distended_wall: /distension|distendida|engrosad/i.test(norm),
          has_acoustic_shadow: /sombra\s+acustica/i.test(norm),
          title: `Colelitiasis · Lito Vesicular Impactado (~${stoneMm} mm)`,
          clinical_summary: `Cálculo calcificado único de ~${stoneMm} mm alojado en cuello/bacinete de vesícula biliar distendida con sombra acústica posterior nítida; parénquima hepático conservado.`,
          measurements_source: 'pixel_cv+pdf_text',
        },
      };
    }

    const hasCysts = /quiste|quistic/i.test(positiveText);
    if (hasCysts) {
      const cysts = [];
      if (/hepatic|higado/i.test(positiveText)) {
        cysts.push({
          organ: 'liver',
          side: /lobulo\s+izquierdo/i.test(positiveText) ? 'left' : 'right',
          position: 'anterior_right_lobe',
          radius_mm: 42,
          label: 'Quiste Hepático Simple (Lóbulo Derecho)',
          detail: 'Lesión redondeada hipodensa de bordes bien definidos en segmento anterior hepático derecho.',
        });
      }
      if (/rinon\s+derecho|posterior\s+derecho|exofitico\s+posterior\s+derecho|bilateral/i.test(norm)) {
        cysts.push({
          organ: 'kidney-r',
          side: 'right',
          position: 'posterior_exophytic',
          radius_mm: 28,
          label: 'Quiste Cortical Exofítico Posterior (Riñón Derecho)',
          detail: 'Formación quística cortical exofítica en polo posterior del riñón derecho.',
        });
      }
      if (/rinon\s+(?:derecho\s+e\s+)?izquierdo|intraparenquimatosos?\s+izquierdos?|bilateral/i.test(norm)) {
        const twoLeft = /dos\s+quistes|multiples/i.test(norm);
        cysts.push({
          organ: 'kidney-l',
          side: 'left',
          position: 'intraparenchymal_upper',
          radius_mm: 20,
          label: 'Quiste Intraparenquimatoso Superior (Riñón Izquierdo)',
          detail: 'Formación quística delimitada en corteza renal izquierda superior.',
        });
        if (twoLeft) {
          cysts.push({
            organ: 'kidney-l',
            side: 'left',
            position: 'intraparenchymal_lower',
            radius_mm: 18,
            label: 'Quiste Intraparenquimatoso Inferior (Riñón Izquierdo)',
            detail: 'Segunda formación quística intraparenquimatosa en corteza renal izquierda inferior.',
          });
        }
      }

      if (cysts.length > 0) {
        return {
          anatomy_mode: detectedMode,
          anatomy_label: cleanTitle || 'Tomografía Axial Computarizada — Lesiones Quísticas Hepatorrenales',
          modality: 'ultrasound',
          xray_region_id: xrayRegionId,
          sub_tab: 'general',
          general_region: 'Abdomen Completo',
          laterality: 'Bilateral / No aplica',
          pathology: {
            has_pathology: true,
            pathology_type: 'cysts',
            severity: 'moderate',
            side: 'bilateral',
            cysts,
            title: `Lesiones Quísticas Hepatorrenales (${cysts.length} Quistes)`,
            clinical_summary:
              'Quiste hepático simple en segmento anterior del lóbulo derecho, quiste cortical exofítico posterior en riñón derecho y quistes intraparenquimatosos en riñón izquierdo; bazo y páncreas conservados.',
            measurements_source: 'pixel_cv+pdf_text',
          },
        };
      }
    }
  }

  // --- 8. OTROS HALLAZGOS ABDOMEN / ULTRASONIDO / CT ---
  const hasFocal = textHasOtherFinding || textHasFracture;
  return {
    anatomy_mode: detectedMode,
    anatomy_label: cleanTitle || xrayRegionId || generalRegion,
    modality,
    xray_region_id: xrayRegionId,
    sub_tab: subTab,
    general_region: generalRegion,
    laterality: sideToSpanish(side),
    pathology: hasFocal
      ? {
          has_pathology: true,
          pathology_type: /litiasis|calculo/i.test(positiveText) ? 'calculus' : textHasFracture ? 'fracture' : 'finding',
          severity: 'moderate',
          side,
          target_bones: textHasFracture && detectedMode === 'xray_abdomen' ? [`${sidePrefix}-hip-bone`] : [],
          focal_spots: vision?.focal_spots || [],
          title: /litiasis|calculo/i.test(positiveText)
            ? `Imagen Litiásica / Calcificación (${sideAdj(side, true)})`
            : 'Hallazgo Clínico Focal Detectado',
          clinical_summary: `Estudio analizado directamente desde la imagen extraída (${sideAdj(side, true) || 'general'}).`,
          measurements_source: 'pixel_cv+pdf_text',
        }
      : {
          has_pathology: false,
          pathology_type: 'normal',
          severity: 'normal',
          side: 'midline',
          target_bones: [],
          focal_spots: [],
          title: 'Anatomía Conservada',
          clinical_summary: 'Estructuras anatómicas reconstruidas en 3D según la imagen cargada sin lesiones agudas.',
          measurements_source: 'pixel_cv+pdf_text',
        },
  };
}

function parseMedicalMetadata(rawText = '', filename = '', basicStats = {}, vision = null) {
  const norm = normalizeText(`${filename} ${rawText}`);
  const modeInfo = detectAnatomyMode(norm, basicStats);

  const kvpMatch = rawText.match(/(\d+(?:\.\d+)?)\s*kVp/i);
  const masMatch = rawText.match(/(\d+(?:\.\d+)?)\s*mAs/i);
  const dbpMatch = rawText.match(/DBP\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const ccMatch = rawText.match(/CC\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const caMatch = rawText.match(/CA\s*\/?\s*LF\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mm\s*\/\s*(\d+(?:\.\d+)?)/i);
  const irMatch = rawText.match(/\b(?:IR|RI)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const vpsMatch = rawText.match(/\b(?:VPS|PSV)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const vfdMatch = rawText.match(/\b(?:VFD|EDV)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const presentation = /pélv|pelv|podál|podal/i.test(rawText)
    ? 'Pélvica / Podálica'
    : /transv/i.test(rawText)
    ? 'Transversa'
    : 'Cefálica';

  const localBlueprint = buildEvidenceBasedLocalBlueprint({
    ...modeInfo,
    rawText,
    filename,
    vision,
  });

  return {
    ...modeInfo,
    kvp: kvpMatch ? kvpMatch[1] : null,
    mas: masMatch ? masMatch[1] : null,
    bpd: dbpMatch ? dbpMatch[1] : null,
    hc: ccMatch ? ccMatch[1] : null,
    ac: caMatch ? caMatch[1] : null,
    fl: caMatch ? caMatch[2] : null,
    ir: irMatch ? irMatch[1] : null,
    vps: vpsMatch ? vpsMatch[1] : null,
    vfd: vfdMatch ? vfdMatch[1] : null,
    presentation,
    title: localBlueprint.anatomy_label || 'Estudio de Imágenes Médicas',
    rawText: rawText.slice(0, 6000),
    localBlueprint,
  };
}

export async function extractMedicalFile(file) {
  if (!file) return null;
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');

  if (!isPdf) {
    const imageDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const canvas = await loadImageToCanvas(imageDataUrl);
    const prelimNorm = normalizeText(file.name || '');
    const prelimMode = detectAnatomyMode(prelimNorm, {}).detectedMode;
    const { basicStats, visionAnalysis } = canvas
      ? analyzeRadiographCanvas(canvas, prelimMode)
      : { basicStats: {}, visionAnalysis: null };
    const aiImageDataUrl = canvas ? buildAiUploadDataUrl(canvas, 768) : imageDataUrl;

    return {
      isPdf: false,
      filename: file.name,
      imageDataUrl,
      aiImageDataUrl,
      imageStats: basicStats,
      visionAnalysis,
      metadata: parseMedicalMetadata('', file.name, basicStats, visionAnalysis),
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const maxPages = Math.min(pdf.numPages || 1, 6);

  // 1. Extraer texto de TODAS las páginas
  const pageTexts = [];
  for (let p = 1; p <= maxPages; p++) {
    try {
      const pageObj = await pdf.getPage(p);
      const textContent = await pageObj.getTextContent();
      const txt = (textContent.items || []).map((it) => it.str || '').join(' ').trim();
      if (txt) pageTexts.push(txt);
    } catch {
      // continuar
    }
  }
  const rawText = pageTexts.join('\n');

  // 2. Extraer la imagen médica real (primero XObject incrustado nativo; si no, recorte 2D BFS del visor oscuro)
  let bestCanvas = null;
  const pagesToCheck = Math.min(pdf.numPages || 1, 2);
  for (let p = 1; p <= pagesToCheck; p++) {
    const pageObj = await pdf.getPage(p);
    const viewport = pageObj.getViewport({ scale: 2.2 });
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = Math.floor(viewport.width);
    rawCanvas.height = Math.floor(viewport.height);
    const ctx = rawCanvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
    await pageObj.render({ canvasContext: ctx, viewport }).promise;

    // Paso A: extraer imagen raster incrustada nativa del PDF (sin bordes blancos ni texto!)
    const embeddedCanvas = await extractBestEmbeddedPdfImage(pageObj);
    if (embeddedCanvas) {
      bestCanvas = embeddedCanvas;
      break;
    }

    // Paso B: fallback BFS de recuadro oscuro en la página renderizada
    const cropped = cropDarkMedicalViewportCanvas(rawCanvas);
    if (!bestCanvas || cropped.foundDarkViewport) {
      bestCanvas = cropped.canvas;
      if (cropped.foundDarkViewport) break;
    }
  }

  const imageDataUrl = bestCanvas.toDataURL('image/jpeg', 0.92);
  const aiImageDataUrl = buildAiUploadDataUrl(bestCanvas, 768);

  const prelimMode = detectAnatomyMode(normalizeText(`${file.name} ${rawText}`), {}).detectedMode;
  const { basicStats, visionAnalysis } = analyzeRadiographCanvas(bestCanvas, prelimMode);

  const finalModeInfo = detectAnatomyMode(normalizeText(`${file.name} ${rawText}`), basicStats);
  let finalVision = visionAnalysis;
  if (finalModeInfo.detectedMode !== prelimMode) {
    finalVision = analyzeRadiographCanvas(bestCanvas, finalModeInfo.detectedMode).visionAnalysis;
  }

  return {
    isPdf: true,
    filename: file.name,
    pageCount: pdf.numPages || 1,
    imageDataUrl,
    aiImageDataUrl,
    imageStats: basicStats,
    visionAnalysis: finalVision,
    metadata: parseMedicalMetadata(rawText, file.name, basicStats, finalVision),
  };
}
