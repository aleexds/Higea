import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const VIEW_SEQUENCE = ['frontal', 'upper_arch', 'lower_arch', 'panoramic'];

function inferViewType(text, index, totalFound) {
  if (totalFound >= 2) {
    return VIEW_SEQUENCE[index % VIEW_SEQUENCE.length];
  }

  const normalized = (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('frontal') || normalized.includes('oclusion') || normalized.includes('sonrisa')) {
    if (!normalized.includes('arcada superior') || index === 0) return 'frontal';
  }
  if (normalized.includes('superior') || normalized.includes('paladar') || normalized.includes('maxilar')) {
    return 'upper_arch';
  }
  if (normalized.includes('inferior') || normalized.includes('mandibul')) {
    return 'lower_arch';
  }
  if (normalized.includes('panoram') || normalized.includes('radiograf') || normalized.includes('cbct')) {
    return 'panoramic';
  }
  return VIEW_SEQUENCE[index % VIEW_SEQUENCE.length];
}

function labelForView(viewType, imgNum) {
  const names = {
    frontal: `Foto ${imgNum} · Oclusión Frontal`,
    upper_arch: `Foto ${imgNum} · Arcada Superior`,
    lower_arch: `Foto ${imgNum} · Arcada Inferior`,
    panoramic: `Foto ${imgNum} · Radiografía`,
  };
  return names[viewType] || `Foto ${imgNum} extraída de PDF`;
}

function resolvePdfObj(store, name) {
  if (!store || !name) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      if (typeof store.has === 'function' && store.has(name)) {
        resolve(store.get(name));
        return;
      }
      store.get(name, (obj) => resolve(obj || null));
    } catch {
      resolve(null);
    }
  });
}

/**
 * Convierte un objeto de imagen decodificado de pdfjs-dist a un Canvas limpio.
 */
function imageObjToCanvas(imgObj) {
  if (!imgObj) return null;
  const width = imgObj.width || imgObj.bitmap?.width || 0;
  const height = imgObj.height || imgObj.bitmap?.height || 0;
  if (width < 150 || height < 110) return null;

  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const outW = Math.round(width * scale);
  const outH = Math.round(height * scale);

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
 * Segmentador visual automático de fotografías dentro de una página PDF renderizada:
 * Elimina texto, encabezados planos y fondo blanco mediante erosión morfológica 5x5 +
 * componentes conexas (BFS) y recorta cada fotografía dental individual en alta resolución.
 */
function segmentPhotosFromCanvas(sourceCanvas) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW < 200 || srcH < 200) return [];

  const gridW = 240;
  const gridH = Math.max(120, Math.round((srcH / srcW) * gridW));

  const work = document.createElement('canvas');
  work.width = gridW;
  work.height = gridH;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (!wctx) return [];
  wctx.drawImage(sourceCanvas, 0, 0, gridW, gridH);

  const imgData = wctx.getImageData(0, 0, gridW, gridH).data;
  const total = gridW * gridH;

  // 1. Máscara inicial de píxeles que no son fondo blanco/papel
  const rawMask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    const lum = (r + g + b) / 3;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    // Foto/contenido denso: no es fondo blanco ni gris clarísimo de tarjeta
    if (lum < 234 || sat > 18) {
      rawMask[i] = 1;
    }
  }

  // 2. Erosión morfológica (radio 2 => bloque 5x5): elimina textos, bordes finos e íconos
  const eroded = new Uint8Array(total);
  for (let y = 2; y < gridH - 2; y++) {
    for (let x = 2; x < gridW - 2; x++) {
      let count = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const row = (y + dy) * gridW;
        for (let dx = -2; dx <= 2; dx++) {
          count += rawMask[row + x + dx];
        }
      }
      if (count >= 21) eroded[y * gridW + x] = 1;
    }
  }

  // 3. Dilatación (radio 2) para restaurar el contorno exacto de cada foto
  const cleanMask = new Uint8Array(total);
  for (let y = 2; y < gridH - 2; y++) {
    for (let x = 2; x < gridW - 2; x++) {
      if (!eroded[y * gridW + x]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        const row = (y + dy) * gridW;
        for (let dx = -2; dx <= 2; dx++) {
          cleanMask[row + x + dx] = 1;
        }
      }
    }
  }

  // 4. Componentes conexas (BFS) para localizar cada rectángulo fotográfico independiente
  const visited = new Uint8Array(total);
  const boxes = [];
  const queue = new Int32Array(total);

  for (let start = 0; start < total; start++) {
    if (!cleanMask[start] || visited[start]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;

    let minX = gridW;
    let maxX = 0;
    let minY = gridH;
    let maxY = 0;
    let pixelCount = 0;

    while (head < tail) {
      const idx = queue[head++];
      const cx = idx % gridW;
      const cy = (idx - cx) / gridW;
      pixelCount++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      const neighbors = [idx - 1, idx + 1, idx - gridW, idx + gridW];
      for (let k = 0; k < 4; k++) {
        const n = neighbors[k];
        if (n < 0 || n >= total || visited[n] || !cleanMask[n]) continue;
        const nx = n % gridW;
        if (Math.abs(nx - cx) > 1) continue;
        visited[n] = 1;
        queue[tail++] = n;
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const aspect = bw / Math.max(bh, 1);
    const fillRatio = pixelCount / Math.max(bw * bh, 1);

    // Filtrar encabezados planos, franjas delgadas y mini-íconos
    if (bw < gridW * 0.17 || bh < gridH * 0.09) continue;
    if (aspect > 3.6 || aspect < 0.35) continue;
    if (fillRatio < 0.52) continue;

    // Verificar que realmente sea una fotografía (varianza de luminancia / textura rica, no un recuadro plano)
    let sumLum = 0;
    let sumLumSq = 0;
    let samples = 0;
    for (let y = minY + 2; y <= maxY - 2; y += 2) {
      for (let x = minX + 2; x <= maxX - 2; x += 2) {
        const p = (y * gridW + x) * 4;
        const lum = (imgData[p] + imgData[p + 1] + imgData[p + 2]) / 3;
        sumLum += lum;
        sumLumSq += lum * lum;
        samples++;
      }
    }
    if (samples < 10) continue;
    const mean = sumLum / samples;
    const std = Math.sqrt(Math.max(0, sumLumSq / samples - mean * mean));
    if (std < 14) continue; // descarta recuadros de color sólido / encabezados del PDF

    boxes.push({ minX, minY, maxX, maxY, bw, bh, cy: (minY + maxY) / 2, cx: (minX + maxX) / 2 });
  }

  // 5. Orden de lectura clínica: arriba -> abajo, izquierda -> derecha
  boxes.sort((a, b) => {
    if (Math.abs(a.cy - b.cy) > gridH * 0.12) return a.cy - b.cy;
    return a.cx - b.cx;
  });

  // 6. Recortar cada foto detectada desde el canvas de alta resolución
  const scaleX = srcW / gridW;
  const scaleY = srcH / gridH;

  return boxes.map((box) => {
    const padX = Math.round(scaleX * 1.2);
    const padY = Math.round(scaleY * 1.2);
    const sx = Math.max(0, Math.round(box.minX * scaleX) + padX);
    const sy = Math.max(0, Math.round(box.minY * scaleY) + padY);
    const sw = Math.min(srcW - sx, Math.max(80, Math.round(box.bw * scaleX) - padX * 2));
    const sh = Math.min(srcH - sy, Math.max(80, Math.round(box.bh * scaleY) - padY * 2));

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = sw;
    cropCanvas.height = sh;
    const cctx = cropCanvas.getContext('2d');
    if (cctx) {
      cctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    }

    return {
      previewUrl: cropCanvas.toDataURL('image/jpeg', 0.92),
      width: sw,
      height: sh,
    };
  });
}

/**
 * Extrae TODAS las fotografías dentales individuales de un PDF:
 * 1) Extrae objetos de imagen incrustados (XObject) si vienen separados.
 * 2) Si una página trae múltiples fotos compuestas/aplanadas (como informes de 1 página),
 *    detecta y recorta automáticamente cada fotografía individual en alta resolución.
 */
export async function extractDentalPdf(fileOrBuffer, { fileName = 'escaneo-dental.pdf', maxPages = 6, maxImages = 6 } = {}) {
  let arrayBuffer;
  let pdfName = fileName;
  let pdfSizeKb = 0;

  if (fileOrBuffer instanceof ArrayBuffer) {
    arrayBuffer = fileOrBuffer;
    pdfSizeKb = Math.max(1, Math.round(arrayBuffer.byteLength / 1024));
  } else {
    pdfName = fileOrBuffer.name || fileName;
    pdfSizeKb = Math.max(1, Math.round((fileOrBuffer.size || 0) / 1024));
    arrayBuffer = await fileOrBuffer.arrayBuffer();
  }

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const pageLimit = Math.min(totalPages, maxPages);

  const extractedImages = [];
  const textParts = [];
  const baseSlug = pdfName.replace(/\.pdf$/i, '');

  for (let p = 1; p <= pageLimit; p++) {
    const page = await pdf.getPage(p);

    // 1. Extraer texto clínico incrustado
    let pageText = '';
    try {
      const content = await page.getTextContent();
      pageText = (content.items || [])
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (pageText) textParts.push(`[Pág. ${p}] ${pageText}`);
    } catch {
      pageText = '';
    }

    // 2. Renderizar la página en alta resolución (decodifica XObjects y habilita segmentación visual)
    const viewport = page.getViewport({ scale: 2.0 });
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = Math.round(viewport.width);
    pageCanvas.height = Math.round(viewport.height);
    const pageCtx = pageCanvas.getContext('2d');
    if (pageCtx) {
      pageCtx.fillStyle = '#FFFFFF';
      pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      await page.render({ canvasContext: pageCtx, viewport }).promise;
    }

    // 3. Paso A: intentar extraer imágenes XObject incrustadas directamente
    const xObjectCanvases = [];
    const seenNames = new Set();

    try {
      const opList = await page.getOperatorList();
      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const isXObject =
          fn === pdfjsLib.OPS.paintImageXObject ||
          fn === pdfjsLib.OPS.paintJpegXObject ||
          fn === pdfjsLib.OPS.paintImageXObjectRepeat;
        const isInline = fn === pdfjsLib.OPS.paintInlineImageXObject;

        if (!isXObject && !isInline) continue;

        let imgObj = null;
        if (isInline) {
          imgObj = opList.argsArray[i]?.[0];
        } else {
          const imgName = opList.argsArray[i]?.[0];
          if (!imgName || seenNames.has(imgName)) continue;
          seenNames.add(imgName);

          imgObj =
            (await resolvePdfObj(page.objs, imgName)) ||
            (await resolvePdfObj(page.commonObjs, imgName));
        }

        const c = imageObjToCanvas(imgObj);
        if (c) xObjectCanvases.push(c);
      }
    } catch {
      // Continuar con segmentación visual si falla lectura de operadores
    }

    // 4. Paso B: si solo vino 0 o 1 imagen (página aplanada / collage), segmentar cada foto individual
    let pagePhotos = [];

    if (xObjectCanvases.length >= 2) {
      pagePhotos = xObjectCanvases.map((c) => ({
        previewUrl: c.toDataURL('image/jpeg', 0.92),
        width: c.width,
        height: c.height,
      }));
    } else {
      const segmentedFromPage = segmentPhotosFromCanvas(pageCanvas);
      if (segmentedFromPage.length >= 2) {
        pagePhotos = segmentedFromPage;
      } else if (xObjectCanvases.length === 1) {
        // Verificar si esa única imagen XObject a su vez es un collage con múltiples fotos
        const segmentedInner = segmentPhotosFromCanvas(xObjectCanvases[0]);
        if (segmentedInner.length >= 2) {
          pagePhotos = segmentedInner;
        } else {
          pagePhotos = [
            {
              previewUrl: xObjectCanvases[0].toDataURL('image/jpeg', 0.92),
              width: xObjectCanvases[0].width,
              height: xObjectCanvases[0].height,
            },
          ];
        }
      } else if (segmentedFromPage.length === 1) {
        pagePhotos = segmentedFromPage;
      } else {
        pagePhotos = [
          {
            previewUrl: pageCanvas.toDataURL('image/jpeg', 0.9),
            width: pageCanvas.width,
            height: pageCanvas.height,
          },
        ];
      }
    }

    pagePhotos.forEach((imgData, localIdx) => {
      if (extractedImages.length >= maxImages) return;
      const globalNum = extractedImages.length + 1;
      const viewType = inferViewType(pageText, pagePhotos.length >= 2 ? localIdx : globalNum - 1, pagePhotos.length);
      const estKb = Math.max(1, Math.round((imgData.previewUrl.length * 3) / 4 / 1024));
      extractedImages.push({
        id: `pdf-img-${Date.now()}-${p}-${localIdx}`,
        page_number: p,
        file_name: `${baseSlug}-foto-${globalNum}.jpg`,
        label: labelForView(viewType, globalNum),
        view_type: viewType,
        width: imgData.width,
        height: imgData.height,
        size_kb: estKb,
        previewUrl: imgData.previewUrl,
        pageText,
        fromPdf: pdfName,
      });
    });
  }

  return {
    pdfName,
    pdfSizeKb,
    pageCount: totalPages,
    extractedImageCount: extractedImages.length,
    extractedText: textParts.join('\n'),
    pages: extractedImages,
  };
}
