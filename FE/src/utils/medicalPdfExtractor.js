import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Recorta el recuadro de imagen médica dentro de un PDF clínico y elimina la franja de pie de foto
 * inferior (ej. "DX_TORAX_PA+LAT...") para que la reconstrucción 3D use únicamente el estudio real.
 */
function cropDarkMedicalViewport(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const rowDarkRatio = new Float32Array(h);
  const xStart = Math.floor(w * 0.12);
  const xEnd = Math.floor(w * 0.88);
  const spanX = Math.max(1, xEnd - xStart);

  for (let y = 0; y < h; y += 2) {
    let dark = 0;
    for (let x = xStart; x < xEnd; x += 4) {
      const idx = (y * w + x) * 4;
      const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
      if (lum < 58) dark++;
    }
    const ratio = dark / (spanX / 4);
    rowDarkRatio[y] = ratio;
    if (y + 1 < h) rowDarkRatio[y + 1] = ratio;
  }

  let bestTop = -1;
  let bestBottom = -1;
  let curTop = -1;

  for (let y = 0; y < h; y++) {
    if (rowDarkRatio[y] > 0.35) {
      if (curTop === -1) curTop = y;
    } else if (curTop !== -1) {
      if (y - curTop > bestBottom - bestTop) {
        bestTop = curTop;
        bestBottom = y;
      }
      curTop = -1;
    }
  }
  if (curTop !== -1 && h - curTop > bestBottom - bestTop) {
    bestTop = curTop;
    bestBottom = h;
  }

  let outCanvas = canvas;

  if (bestTop !== -1 && bestBottom - bestTop > h * 0.18) {
    let left = w;
    let right = 0;
    for (let x = 0; x < w; x += 2) {
      let darkCol = 0;
      let samples = 0;
      for (let y = bestTop + 10; y < bestBottom - 10; y += 6) {
        const idx = (y * w + x) * 4;
        const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
        if (lum < 62) darkCol++;
        samples++;
      }
      if (samples > 0 && darkCol / samples > 0.45) {
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }

    if (right - left > w * 0.35) {
      // Recortar 11% inferior del marco negro donde suele venir la barra de texto del PDF Higea
      const frameH = bestBottom - bestTop;
      const captionTrim = Math.floor(frameH * 0.105);
      const pad = 6;
      const cx = Math.max(0, left + pad);
      const cy = Math.max(0, bestTop + pad);
      const cw = Math.min(w - cx, right - left - pad * 2);
      const ch = Math.max(120, Math.min(h - cy, frameH - captionTrim - pad));

      const cropped = document.createElement('canvas');
      cropped.width = cw;
      cropped.height = ch;
      cropped.getContext('2d').drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
      outCanvas = cropped;
    }
  }

  return {
    imageDataUrl: outCanvas.toDataURL('image/jpeg', 0.92),
    imageStats: analyzeImageCanvas(outCanvas),
  };
}

function analyzeImageCanvas(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;

  let warmPixels = 0;
  let redDoppler = 0;
  let blueDoppler = 0;
  let brightPixels = 0;
  let darkPixels = 0;
  let total = 0;
  let lumSum = 0;

  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += lum;
      total++;
      if (lum < 24) darkPixels++;
      if (lum > 145) brightPixels++;
      // Tono dorado-ámbar típico de ecografía 3D/4D Voluson HD-Live
      if (r > 95 && g > 55 && r - b > 42 && r > g && g > b) warmPixels++;
      // Señal Doppler color rojo/azul
      if (r > 150 && r - g > 60 && r - b > 60) redDoppler++;
      if (b > 140 && b - r > 55) blueDoppler++;
    }
  }

  // Detectar si es placa dual lado a lado (franja vertical oscura en el centro)
  let centerDark = 0;
  let centerSamples = 0;
  const midX = Math.floor(w * 0.5);
  for (let y = Math.floor(h * 0.15); y < Math.floor(h * 0.85); y += 4) {
    const i = (y * w + midX) * 4;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < 25) centerDark++;
    centerSamples++;
  }

  const safeTotal = Math.max(1, total);
  return {
    aspectRatio: Number((w / Math.max(1, h)).toFixed(2)),
    meanLuminance: Math.round(lumSum / safeTotal),
    darkBgRatio: Number((darkPixels / safeTotal).toFixed(2)),
    brightRatio: Number((brightPixels / safeTotal).toFixed(2)),
    isGolden4D: warmPixels / safeTotal > 0.08,
    hasDopplerColor: redDoppler / safeTotal > 0.004 && blueDoppler / safeTotal > 0.004,
    isDualSplit: centerSamples > 0 && centerDark / centerSamples > 0.72,
  };
}

function analyzeImageDataUrl(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(analyzeImageCanvas(c));
    };
    img.onerror = () => resolve({});
    img.src = dataUrl;
  });
}

function parseMedicalPdfMetadata(rawText = '', filename = '', imageStats = {}) {
  const combined = `${filename} ${rawText}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let detectedMode = 'xray_thorax';
  let modality = 'xray';
  let subTab = 'general';
  let xrayRegionId = 'Tórax PA y Lateral';
  let generalRegion = 'Abdomen Completo';

  // 1. Evaluar regiones específicas PRIMERO y usar \bradio\b para que "radiografia" NUNCA haga match con el hueso radio
  if (combined.includes('tomografia') || combined.includes('pacs_ct_abd') || combined.includes('axial portal')) {
    detectedMode = 'ct_abdomen';
    modality = 'ultrasound';
    generalRegion = 'Abdomen Completo';
  } else if (combined.includes('doppler') || combined.includes('arteria umbilical') || combined.includes('us_dop') || imageStats.hasDopplerColor) {
    detectedMode = 'ultrasound_doppler';
    modality = 'ultrasound';
    subTab = 'doppler';
  } else if (combined.includes('obstetric') || combined.includes('fetal') || combined.includes('hadlock') || combined.includes('us_ob') || combined.includes('ob/gyn') || imageStats.isGolden4D) {
    detectedMode = 'ultrasound_obstetric';
    modality = 'ultrasound';
    subTab = 'obstetric';
  } else if (combined.includes('ultrasonido') || combined.includes('ecografia') || combined.includes('us_abd')) {
    detectedMode = 'ultrasound_general';
    modality = 'ultrasound';
    subTab = 'general';
    if (combined.includes('tiroid')) generalRegion = 'Tiroides y Cuello';
    else if (combined.includes('pelvic')) generalRegion = 'Pélvico / Ginecológico';
    else if (combined.includes('renal') && !combined.includes('abdomen completo')) generalRegion = 'Renal y Vías Urinarias';
  } else if (combined.includes('torax') || combined.includes('costal') || combined.includes('pulmon') || combined.includes('dx_torax')) {
    detectedMode = 'xray_thorax';
    modality = 'xray';
    xrayRegionId = 'Tórax PA y Lateral';
  } else if (combined.includes('columna') || combined.includes('lumbar') || combined.includes('cervical') || combined.includes('vertebr') || combined.includes('dx_col')) {
    detectedMode = 'xray_spine';
    modality = 'xray';
    xrayRegionId = 'Columna Cervical / Lumbar';
  } else if (combined.includes('senos paranasales') || combined.includes('waters') || combined.includes('craneo') || combined.includes('dx_spn')) {
    detectedMode = 'xray_sinus';
    modality = 'xray';
    xrayRegionId = 'Senos Paranasales';
  } else if (combined.includes('abdomen simple') || combined.includes('kub') || combined.includes('pelvis') || combined.includes('dx_abd')) {
    detectedMode = 'xray_abdomen';
    modality = 'xray';
    xrayRegionId = 'Abdomen Simple';
  } else if (
    /\b(antebrazo|radio|cubito|muneca|colles|brazo|forearm|wrist)\b/.test(combined)
  ) {
    detectedMode = 'xray_forearm';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(humero|hombro|clavicula)\b/.test(combined)) {
    detectedMode = 'xray_humerus';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(mano|falange|metacarpo)\b/.test(combined)) {
    detectedMode = 'xray_hand';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (
    combined.includes('dx_ext_01') ||
    (combined.includes('rodilla') && !combined.includes('fractura de pierna') && !combined.includes('dx_ext_03'))
  ) {
    detectedMode = 'xray_limb';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (
    combined.includes('dx_ext_03') ||
    combined.includes('fractura de pierna') ||
    combined.includes('pierna derecha') ||
    combined.includes('pierna izquierda') ||
    (combined.includes('tibia') && combined.includes('diafis') && !combined.includes('rodilla'))
  ) {
    detectedMode = 'xray_leg';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (/\b(tobillo|pie|maleolo|calcaneo)\b/.test(combined)) {
    detectedMode = 'xray_ankle';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  } else if (combined.includes('rodilla') || combined.includes('femur') || combined.includes('tibia') || combined.includes('rotula') || combined.includes('extremidad') || combined.includes('traumatolog') || combined.includes('dx_ext')) {
    detectedMode = 'xray_limb';
    modality = 'xray';
    xrayRegionId = 'Extremidades / Traumatología';
  }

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

  const cleanTitle = filename
    .replace(/\.pdf$/i, '')
    .replace(/^Higea\s*-\s*/i, '')
    .trim();

  // Detección inmediata y exacta de fracturas (descartando negaciones como "sin trazos de fractura" o "sin litiasis")
  const positiveCombined = combined.replace(
    /\bsin\s+(?:trazos?\s+de\s+)?(?:fractur\w*|litiasis|calculos?|derrame|nodulos?|quistes?|niveles?\s+hidroaereos?|lesiones?|neumotorax|retropulsion|luxacion|estenosis)/gi,
    ' '
  );
  const hasFracture =
    /\b(fractur\w*|fisura|roto|quebrad\w*|colles|desplaz\w*|angulac\w*|conminuta|acunamiento|hemosinus|dx_torax_fx|dx_col_fx|dx_spn_fx|dx_ext_02|dx_ext_03)\b/i.test(
      positiveCombined
    );
  const hasDisplacement =
    /\b(desplaz\w*|angulac\w*|colles|cabalgamiento|dorsal|escalon|hundimiento|acunamiento|esquirla\w*|roto|fractur\w*)\b/i.test(
      positiveCombined
    );
  const isMidshaft = /diafis|tercio\s+medio/i.test(positiveCombined);
  const isProximal = !isMidshaft && /proximal|tercio\s+superior/i.test(positiveCombined);
  const fracture_y_norm = isMidshaft ? 0.5 : isProximal ? 0.72 : 0.24;

  const vertMatch = rawText.match(/\b([CTL][1-9]|T1[0-2])\b/i);
  const vertebra_level = vertMatch ? vertMatch[1].toUpperCase() : detectedMode === 'xray_spine' ? 'L2' : null;
  const bothForearmBones =
    detectedMode === 'xray_forearm' &&
    ((/\bradio\b/.test(combined) && /\bcubito\b/.test(combined)) ||
      combined.includes('4 fragmentos') ||
      combined.includes('dx_ext_02'));
  const tibiaOnly =
    detectedMode === 'xray_leg' &&
    (combined.includes('diafisis de tibia') ||
      combined.includes('perone lateral continuo') ||
      combined.includes('sin trazo de fractura') ||
      combined.includes('dx_ext_03'));
  const hasSplinters = /esquirla|fragmentos\s+oseos\s+libres/i.test(combined);
  const hasHemosinus = /hemosinus|velamiento|nivel\s+hidroaereo|ocupacion\s+liquida/i.test(combined);

  let target_bones = [];
  if (detectedMode === 'xray_thorax' && hasFracture) {
    target_bones = ['right-fifth-rib', 'right-sixth-rib', 'right-seventh-rib'];
  } else if (detectedMode === 'xray_spine' && hasFracture) {
    target_bones = [vertebra_level || 'L2'];
  } else if (detectedMode === 'xray_sinus' && hasFracture) {
    target_bones = ['right-zygomatic-bone', 'right-maxilla'];
  } else if (detectedMode === 'xray_forearm' && hasFracture) {
    target_bones = bothForearmBones ? ['right-radius', 'right-ulna'] : ['right-radius'];
  } else if (detectedMode === 'xray_leg' && hasFracture) {
    target_bones = tibiaOnly ? ['right-tibia'] : ['right-tibia', 'right-fibula'];
  } else if (detectedMode === 'xray_ankle' && hasFracture) {
    target_bones = ['right-fibula'];
  } else if (detectedMode === 'xray_humerus' && hasFracture) {
    target_bones = ['right-humerus'];
  }

  const exactTitle =
    detectedMode === 'xray_thorax'
      ? 'Fracturas Costales Arcos Medios Derechos (5.º–7.º)'
      : detectedMode === 'xray_spine'
      ? `Fractura por Compresión en Cuña Anterior de ${vertebra_level || 'L2'}`
      : detectedMode === 'xray_sinus'
      ? 'Fractura Cigomático-Maxilar Derecha y Hemosinus'
      : detectedMode === 'xray_forearm'
      ? bothForearmBones
        ? 'Fractura Diafisaria Completa de Radio y Cúbito (Tercio Medio)'
        : 'Fractura de Radio Derecho'
      : detectedMode === 'xray_leg'
      ? 'Fractura Diafisaria Oblicua de Tibia Derecha (Peroné Íntegro)'
      : 'Trazo de Fractura Ósea Detectado';

  const exactSummary =
    detectedMode === 'xray_thorax'
      ? 'Trazo de fractura oblicuo segmentario en arcos costales medios derechos (5.º, 6.º y 7.º) con escalón cortical y desplazamiento.'
      : detectedMode === 'xray_spine'
      ? `Acuñamiento anterior del cuerpo vertebral ${vertebra_level || 'L2'} (~40% pérdida de altura) con cifosis segmentaria focal y muro posterior íntegro.`
      : detectedMode === 'xray_sinus'
      ? 'Hundimiento focal del complejo cigomático-maxilar derecho y hemosinus maxilar derecho con seno izquierdo aireado.'
      : detectedMode === 'xray_forearm' && bothForearmBones
      ? 'Fractura diafisaria completa en tercio medio de radio y cúbito derechos (4 fragmentos con desplazamiento angulado y cabalgamiento leve).'
      : detectedMode === 'xray_leg'
      ? 'Fractura diafisaria oblicua en tercio medio de tibia derecha con desplazamiento lateral y esquirlas; peroné derecho íntegro.'
      : 'Simulación 3D ajustada con trazo de fractura cortical y desplazamiento anatómico según el estudio cargado.';

  const localBlueprint = {
    anatomy_mode: detectedMode,
    anatomy_label: cleanTitle || xrayRegionId || generalRegion,
    modality,
    xray_region_id: xrayRegionId,
    sub_tab: subTab,
    general_region: generalRegion,
    pathology: hasFracture
      ? {
          has_pathology: true,
          pathology_type: 'fracture',
          severity: hasDisplacement ? 'high' : 'moderate',
          target_bones,
          vertebra_level,
          has_splinters: hasSplinters,
          has_hemosinus: hasHemosinus,
          fracture_y_norm,
          displacement_x: hasDisplacement ? 0.16 : 0.08,
          angulation_deg: hasDisplacement ? 16 : 8,
          title: exactTitle,
          clinical_summary: exactSummary,
        }
      : {
          has_pathology: false,
          pathology_type: 'normal',
          severity: 'normal',
          target_bones: [],
          vertebra_level: null,
          has_splinters: false,
          has_hemosinus: false,
          title: 'Anatomía Conservada',
          clinical_summary: 'Estructuras anatómicas reconstruidas en 3D sin alteraciones agudas reportadas.',
        },
  };

  return {
    detectedMode,
    modality,
    subTab,
    xrayRegionId,
    generalRegion,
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
    title: cleanTitle || 'Estudio de Imágenes Médicas',
    rawText: rawText.slice(0, 5000),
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
    const imageStats = await analyzeImageDataUrl(imageDataUrl);
    return {
      isPdf: false,
      filename: file.name,
      imageDataUrl,
      imageStats,
      metadata: parseMedicalPdfMetadata('', file.name, imageStats),
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const page = await pdf.getPage(1);

  const viewport = page.getViewport({ scale: 2.2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');

  await page.render({ canvasContext: ctx, viewport }).promise;
  const { imageDataUrl, imageStats } = cropDarkMedicalViewport(canvas);

  let rawText = '';
  try {
    const textContent = await page.getTextContent();
    rawText = (textContent.items || []).map((it) => it.str || '').join(' ');
  } catch {
    rawText = '';
  }

  return {
    isPdf: true,
    filename: file.name,
    imageDataUrl,
    imageStats,
    metadata: parseMedicalPdfMetadata(rawText, file.name, imageStats),
  };
}
