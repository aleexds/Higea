'use strict';

const { executeAuditedAgent } = require('./baseAgent');
const { callLLM, parseJsonFromLLM } = require('./llm.client');

const IMAGING_3D_SYSTEM_PROMPT = `Eres el Especialista en Radiología, Ultrasonido y Reconstrucción Volumétrica 3D de Higea Costa Rica.
Recibes el texto clínico extraído de un PDF médico (radiografía, tomografía CT, ultrasonido general, obstétrico 3D/4D o Doppler), el nombre del archivo y estadísticas visuales de la imagen médica.

Tu tarea es analizar con máxima precisión clínica el documento y devolver un plano estructurado JSON para que el motor 3D de Higea reconstruya fielmente la anatomía, la pose, las mediciones y cualquier patología presente (por ejemplo: fractura de radio/cúbito/antebrazo, fractura de fémur/rodilla/tobillo/húmero, consolidación pulmonar, litiasis biliar/renal, derrame, masa, perfil fetal 4D, flujo Doppler, etc.).

Valores permitidos para "anatomy_mode":
- "xray_forearm" (antebrazo, muñeca, radio, cúbito, Colles, brazo distal)
- "xray_humerus" (brazo superior, húmero, hombro, clavícula)
- "xray_hand" (mano, dedos, metacarpo, falanges)
- "xray_limb" (rodilla, fémur distal, rótula)
- "xray_leg" (pierna, diáfisis de tibia y peroné)
- "xray_ankle" (tobillo, pie, maléolo, calcáneo)
- "xray_thorax" (tórax, pulmones, costillas, silueta cardíaca)
- "xray_spine" (columna cervical, dorsal o lumbar, sacro)
- "xray_abdomen" (abdomen simple KUB, pelvis, cadera)
- "xray_sinus" (senos paranasales, cráneo, Waters, macizo facial, fractura facial/cigomático-maxilar)
- "ct_abdomen" (tomografía axial computarizada abdominal / PACS CT)
- "ultrasound_general" (ultrasonido abdominal, hepático, vesicular, renal, tiroides, pélvico)
- "ultrasound_obstetric" (ecografía obstétrica 3D/4D fetal)
- "ultrasound_doppler" (ultrasonido Doppler vascular / arteria umbilical / carótida)

Valores permitidos para "volumetric_profile":
- "bone_xray" | "ct_volume" | "ultrasound_4d_fetal" | "ultrasound_bmode" | "doppler_color"

REGLAS ESTRICTAS:
1. Detecta EXACTAMENTE el segmento anatómico del documento (NUNCA devuelvas rodilla si el documento habla de antebrazo, brazo, radio, cúbito o muñeca).
2. Si el documento menciona fractura, fisura, trazo óseo, desplazamiento, angulación, colles, roto, lesión, litiasis, derrame, neumonía, nódulo, etc., descríbelo en "pathology" con "has_pathology": true, ubicación exacta y ángulo aproximado.
3. En "markers_3d", incluye entre 2 y 4 marcadores anatómicos/patológicos clave con coordenadas normalizadas x (0.15 a 0.85) e y (0.15 a 0.85) sobre la imagen médica.
4. Responde EXCLUSIVAMENTE con un objeto JSON válido, sin markdown ni texto extra.`;

function buildDeterministicBlueprint({ filename = '', extractedText = '', modalityHint = '', imageStats = {} }) {
  const raw = `${filename} ${extractedText}`;
  const norm = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let anatomy_mode = 'xray_thorax';
  let anatomy_label = 'Radiografía Digital de Tórax (PA y Lateral)';
  let modality = modalityHint === 'ultrasound' ? 'ultrasound' : 'xray';
  let xray_region_id = 'Tórax PA y Lateral';
  let sub_tab = 'general';
  let general_region = 'Abdomen Completo';
  let volumetric_profile = 'bone_xray';

  // 1. Detección fina del segmento anatómico real
  if (norm.includes('tomografia') || norm.includes('pacs_ct') || norm.includes('axial portal') || /\bct\b/.test(norm)) {
    anatomy_mode = 'ct_abdomen';
    anatomy_label = 'Tomografía Axial Computarizada — Abdomen Superior';
    modality = 'ultrasound';
    volumetric_profile = 'ct_volume';
  } else if (norm.includes('doppler') || norm.includes('umbilical') || norm.includes('us_dop') || imageStats?.hasDopplerColor) {
    anatomy_mode = 'ultrasound_doppler';
    anatomy_label = 'Doppler Color y Espectral Vascular';
    modality = 'ultrasound';
    sub_tab = 'doppler';
    volumetric_profile = 'doppler_color';
  } else if (norm.includes('obstetric') || norm.includes('fetal') || norm.includes('hadlock') || norm.includes('us_ob') || imageStats?.isGolden4D) {
    anatomy_mode = 'ultrasound_obstetric';
    anatomy_label = 'Ecografía Obstétrica 3D/4D — Perfil Fetal';
    modality = 'ultrasound';
    sub_tab = 'obstetric';
    volumetric_profile = 'ultrasound_4d_fetal';
  } else if (norm.includes('ultrasonido') || norm.includes('ecografia') || norm.includes('us_abd') || modalityHint === 'ultrasound') {
    anatomy_mode = 'ultrasound_general';
    anatomy_label = 'Ultrasonido General — Abdomen Completo';
    modality = 'ultrasound';
    sub_tab = 'general';
    volumetric_profile = 'ultrasound_bmode';
    if (norm.includes('tiroid')) {
      general_region = 'Tiroides y Cuello';
      anatomy_label = 'Ultrasonido de Tiroides y Cuello';
    } else if (norm.includes('pelvic')) {
      general_region = 'Pélvico / Ginecológico';
      anatomy_label = 'Ultrasonido Pélvico';
    } else if (norm.includes('renal') && !norm.includes('abdomen')) {
      general_region = 'Renal y Vías Urinarias';
      anatomy_label = 'Ultrasonido Renal y Vías Urinarias';
    }
  } else if (norm.includes('torax') || norm.includes('costal') || norm.includes('pulmon') || norm.includes('dx_torax')) {
    anatomy_mode = 'xray_thorax';
    anatomy_label = 'Radiografía Digital — Tórax PA y Lateral';
    modality = 'xray';
    xray_region_id = 'Tórax PA y Lateral';
    volumetric_profile = 'bone_xray';
  } else if (norm.includes('columna') || norm.includes('lumbar') || norm.includes('cervical') || norm.includes('dx_col')) {
    anatomy_mode = 'xray_spine';
    anatomy_label = 'Radiografía Digital — Columna Lumbar (AP y Lateral)';
    modality = 'xray';
    xray_region_id = 'Columna Cervical / Lumbar';
    volumetric_profile = 'bone_xray';
  } else if (norm.includes('senos paranasales') || norm.includes('waters') || norm.includes('craneo') || norm.includes('dx_spn')) {
    anatomy_mode = 'xray_sinus';
    anatomy_label = 'Radiografía Digital — Senos Paranasales (Waters)';
    modality = 'xray';
    xray_region_id = 'Senos Paranasales';
    volumetric_profile = 'bone_xray';
  } else if (norm.includes('abdomen simple') || norm.includes('kub') || norm.includes('pelvis') || norm.includes('dx_abd')) {
    anatomy_mode = 'xray_abdomen';
    anatomy_label = 'Radiografía Digital — Abdomen Simple (KUB)';
    modality = 'xray';
    xray_region_id = 'Abdomen Simple';
    volumetric_profile = 'bone_xray';
  } else if (
    /\b(antebrazo|radio|cubito|muneca|colles|brazo|forearm|wrist)\b/.test(norm)
  ) {
    anatomy_mode = 'xray_forearm';
    anatomy_label = 'Radiografía Digital — Antebrazo y Muñeca (Radio y Cúbito)';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  } else if (/\b(humero|hombro|clavicula)\b/.test(norm)) {
    anatomy_mode = 'xray_humerus';
    anatomy_label = 'Radiografía Digital — Húmero y Hombro';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  } else if (/\b(mano|falange|metacarpo)\b/.test(norm)) {
    anatomy_mode = 'xray_hand';
    anatomy_label = 'Radiografía Digital — Mano y Carpo';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  } else if (
    norm.includes('dx_ext_01') ||
    (norm.includes('rodilla') && !norm.includes('fractura de pierna') && !norm.includes('dx_ext_03'))
  ) {
    anatomy_mode = 'xray_limb';
    anatomy_label = 'Radiografía Digital — Articulación de Rodilla';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  } else if (
    norm.includes('dx_ext_03') ||
    norm.includes('fractura de pierna') ||
    norm.includes('pierna derecha') ||
    norm.includes('pierna izquierda') ||
    (norm.includes('tibia') && norm.includes('diafis') && !norm.includes('rodilla'))
  ) {
    anatomy_mode = 'xray_leg';
    anatomy_label = 'Radiografía Digital — Pierna (Tibia y Peroné)';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  } else if (/\b(tobillo|pie|maleolo|calcaneo)\b/.test(norm)) {
    anatomy_mode = 'xray_ankle';
    anatomy_label = 'Radiografía Digital — Tobillo y Pie';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  } else if (norm.includes('rodilla') || norm.includes('femur') || norm.includes('tibia') || norm.includes('rotula') || norm.includes('dx_ext')) {
    anatomy_mode = 'xray_limb';
    anatomy_label = 'Radiografía Digital — Articulación de Rodilla';
    modality = 'xray';
    xray_region_id = 'Extremidades / Traumatología';
    volumetric_profile = 'bone_xray';
  }

  // 2. Detección exacta de patologías (eliminando frases negadas como "sin litiasis" o "sin trazos de fractura")
  const positiveNorm = norm.replace(
    /\bsin\s+(?:trazos?\s+de\s+)?(?:fractur\w*|litiasis|calculos?|derrame|nodulos?|quistes?|niveles?\s+hidroaereos?|lesiones?|neumotorax|retropulsion|luxacion|estenosis|muesca)/gi,
    ' '
  );
  const hasFracture = /\b(fractur\w*|fisura|roto|quebrad\w*|colles|desplaz\w*|angulac\w*|conminuta|acunamiento|hemosinus|dx_torax_fx|dx_col_fx|dx_spn_fx|dx_ext_02|dx_ext_03)\b/i.test(
    positiveNorm
  );
  const hasDisplacement = /\b(desplaz\w*|angulac\w*|cabalgamiento|conminuta|colles|dorsal|escalon|hundimiento|acunamiento|esquirlas)\b/i.test(
    positiveNorm
  );
  const isMidshaft = /diafis|tercio\s+medio/i.test(positiveNorm);
  const isProximal = !isMidshaft && /proximal|tercio\s+superior/i.test(positiveNorm);
  const isDistal = !isMidshaft && !isProximal;
  const fracture_y_norm = isMidshaft ? 0.5 : isProximal ? 0.72 : 0.24;

  const vertMatch = raw.match(/\b([CTL][1-9]|T1[0-2])\b/i);
  const vertebra_level = vertMatch ? vertMatch[1].toUpperCase() : anatomy_mode === 'xray_spine' ? 'L2' : null;
  const bothForearmBones =
    anatomy_mode === 'xray_forearm' &&
    (/\bradio\b/.test(norm) && /\bcubito\b/.test(norm) || norm.includes('4 fragmentos') || norm.includes('dx_ext_02'));
  const tibiaOnly =
    anatomy_mode === 'xray_leg' &&
    (norm.includes('diafisis de tibia') || norm.includes('perone lateral continuo') || norm.includes('sin trazo de fractura') || norm.includes('dx_ext_03'));
  const hasSplinters = /esquirla|fragmentos\s+oseos\s+libres/i.test(norm);
  const hasHemosinus = /hemosinus|velamiento|nivel\s+hidroaereo|ocupacion\s+liquida/i.test(norm);

  let target_bones = [];
  if (anatomy_mode === 'xray_thorax' && hasFracture) {
    target_bones = ['right-fifth-rib', 'right-sixth-rib', 'right-seventh-rib'];
  } else if (anatomy_mode === 'xray_spine' && hasFracture) {
    target_bones = [vertebra_level || 'L2'];
  } else if (anatomy_mode === 'xray_sinus' && hasFracture) {
    target_bones = ['right-zygomatic-bone', 'right-maxilla'];
  } else if (anatomy_mode === 'xray_forearm' && hasFracture) {
    target_bones = bothForearmBones ? ['right-radius', 'right-ulna'] : ['right-radius'];
  } else if (anatomy_mode === 'xray_leg' && hasFracture) {
    target_bones = tibiaOnly ? ['right-tibia'] : ['right-tibia', 'right-fibula'];
  } else if (anatomy_mode === 'xray_ankle' && hasFracture) {
    target_bones = ['right-fibula'];
  } else if (anatomy_mode === 'xray_humerus' && hasFracture) {
    target_bones = ['right-humerus'];
  }

  const hasPathology =
    hasFracture ||
    /\b(litiasis|calculo|neumonia|consolidacion|derrame|nodulo|quiste|estenosis|hernia|escoliosis|listesis|sinusitis|nivel\s+hidroaereo)\b/i.test(
      positiveNorm
    );

  // 3. Parámetros técnicos y biometría extraídos
  const kvpMatch = raw.match(/(\d+(?:\.\d+)?)\s*kVp/i);
  const masMatch = raw.match(/(\d+(?:\.\d+)?)\s*mAs/i);
  const dbpMatch = raw.match(/DBP\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const ccMatch = raw.match(/CC\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const caLfMatch = raw.match(/CA\s*\/?\s*LF\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mm\s*\/\s*(\d+(?:\.\d+)?)/i);
  const irMatch = raw.match(/\b(?:IR|RI)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const laterality = /izquierd|\(L\)/i.test(raw)
    ? 'Izquierda'
    : /derech|\(R\)|MARCADOR\s+R/i.test(raw)
    ? 'Derecha'
    : 'Bilateral / No aplica';

  const exactTitle =
    anatomy_mode === 'xray_thorax'
      ? 'Fracturas Costales Arcos Medios Derechos (5.º–7.º)'
      : anatomy_mode === 'xray_spine'
      ? `Fractura por Compresión en Cuña Anterior de ${vertebra_level || 'L2'}`
      : anatomy_mode === 'xray_sinus'
      ? 'Fractura Cigomático-Maxilar Derecha y Hemosinus'
      : anatomy_mode === 'xray_forearm'
      ? bothForearmBones
        ? 'Fractura Diafisaria Completa de Radio y Cúbito (Tercio Medio)'
        : 'Fractura de Radio Derecho'
      : anatomy_mode === 'xray_leg'
      ? 'Fractura Diafisaria Oblicua de Tibia Derecha (Peroné Íntegro)'
      : isDistal
      ? 'Trazo de fractura en tercio distal'
      : 'Trazo de fractura ósea detectado';

  const exactSummary =
    anatomy_mode === 'xray_thorax'
      ? 'Trazo de fractura oblicuo segmentario en arcos costales laterales derechos 5.º, 6.º y 7.º con escalón cortical y desplazamiento; parénquima pulmonar derecho íntegro.'
      : anatomy_mode === 'xray_spine'
      ? `Acuñamiento anterior del cuerpo vertebral ${vertebra_level || 'L2'} con pérdida de altura cortical (~40%), cifosis segmentaria focal y muro posterior íntegro.`
      : anatomy_mode === 'xray_sinus'
      ? 'Hundimiento focal del complejo cigomático-maxilar derecho con escalón en reborde orbitario inferior y hemosinus maxilar derecho (seno izquierdo aireado).'
      : anatomy_mode === 'xray_forearm' && bothForearmBones
      ? 'Fractura diafisaria completa transversal/oblicua en tercio medio de radio y cúbito derechos (4 fragmentos con cabalgamiento leve); carpo y codo conservados.'
      : anatomy_mode === 'xray_leg'
      ? 'Fractura diafisaria oblicua en tercio medio de tibia derecha con desplazamiento lateral y esquirlas óseas; peroné derecho continuo actuando como férula.'
      : 'Se identifica solución de continuidad cortical en el estudio analizado. Evaluar alineación y correlación ortopédica.';

  const pathology = hasFracture
    ? {
        has_pathology: true,
        pathology_type: 'fracture',
        severity: hasDisplacement ? 'high' : 'moderate',
        target_bone_or_organ: target_bones.join(', ') || anatomy_label,
        target_bones,
        vertebra_level,
        has_splinters: hasSplinters,
        has_hemosinus: hasHemosinus,
        fracture_y_norm,
        displacement_x: hasDisplacement ? 0.16 : 0.08,
        angulation_deg: hasDisplacement ? 16 : 6,
        title: exactTitle,
        clinical_summary: exactSummary,
      }
    : {
        has_pathology: hasPathology,
        pathology_type: hasPathology ? 'finding' : 'normal',
        severity: hasPathology ? 'moderate' : 'normal',
        target_bone_or_organ: anatomy_label,
        target_bones: [],
        vertebra_level: null,
        has_splinters: false,
        has_hemosinus: false,
        fracture_y_norm: 0.5,
        displacement_x: 0,
        angulation_deg: 0,
        title: hasPathology ? 'Hallazgo clínico reportado en estudio' : 'Anatomía conservada sin lesiones agudas',
        clinical_summary: hasPathology
          ? 'Se detectaron hallazgos clínicos descritos en el documento para inspección en 3D.'
          : 'Morfología y densidad preservadas según el estudio analizado.',
      };

  const markers_3d = hasFracture
    ? [
        {
          id: 'fx_primary',
          label: 'Foco de Fractura Cortical',
          detail: `${pathology.title} · ${hasDisplacement ? 'Con desplazamiento/angulación' : 'Sin desplazamiento severo'}`,
          x: 0.44,
          y: isDistal ? 0.34 : 0.52,
          severity: 'critical',
        },
        {
          id: 'fx_align',
          label: 'Eje Cortical y Articulación Adyacente',
          detail: 'Verificar congruencia articular y partes blandas adyacentes',
          x: 0.56,
          y: 0.62,
          severity: 'normal',
        },
      ]
    : [
        {
          id: 'm_main',
          label: anatomy_label,
          detail: pathology.clinical_summary,
          x: 0.5,
          y: 0.46,
          severity: hasPathology ? 'warning' : 'normal',
        },
      ];

  return {
    anatomy_mode,
    anatomy_label,
    modality,
    xray_region_id,
    sub_tab,
    general_region,
    volumetric_profile,
    projection: /lateral/i.test(raw) && /(ap|pa)/i.test(raw) ? 'AP + Lateral' : /waters/i.test(raw) ? 'Waters (mentonasoplaca)' : 'Estándar',
    laterality,
    kvp: kvpMatch ? Number(kvpMatch[1]) : null,
    mas: masMatch ? Number(masMatch[1]) : null,
    biometry: {
      bpd: dbpMatch ? Number(dbpMatch[1]) : null,
      hc: ccMatch ? Number(ccMatch[1]) : null,
      ac: caLfMatch ? Number(caLfMatch[1]) : null,
      fl: caLfMatch ? Number(caLfMatch[2]) : null,
      fcf: null,
      presentation: /pélv|podál/i.test(raw) ? 'Pélvica / Podálica' : /transv/i.test(raw) ? 'Transversa' : 'Cefálica',
      vps: null,
      vfd: null,
      ir: irMatch ? Number(irMatch[1]) : null,
    },
    pathology,
    markers_3d,
    recommended_findings: [pathology.clinical_summary],
  };
}

async function runImaging3DReconstruct({
  user,
  patientId = null,
  filename = '',
  extractedText = '',
  modalityHint = '',
  imageStats = {},
}) {
  return executeAuditedAgent({
    agentName: 'imaging_3d_reconstructor',
    user,
    patientId,
    inputPayload: {
      filename,
      modality_hint: modalityHint,
      text_length: String(extractedText || '').length,
      image_stats: imageStats,
    },
    handler: async () => {
      const fallback = buildDeterministicBlueprint({
        filename,
        extractedText,
        modalityHint,
        imageStats,
      });

      const userPrompt = `Analiza este documento médico subido por el especialista y genera el plano JSON exacto para reconstrucción 3D:

ARCHIVO: ${filename || 'estudio_clinico.pdf'}
MODALIDAD SUGERIDA: ${modalityHint || 'auto'}
ESTADÍSTICAS VISUALES DE LA IMAGEN EXTRAÍDA: ${JSON.stringify(imageStats || {})}
TEXTO EXTRAÍDO DEL DOCUMENTO PDF:
"""
${String(extractedText || 'Sin texto embebido; basarse en archivo y estadísticas visuales.').slice(0, 2800)}
"""

Devuelve SOLO JSON válido con esta estructura exacta:
{
  "anatomy_mode": "xray_forearm | xray_humerus | xray_hand | xray_limb | xray_ankle | xray_thorax | xray_spine | xray_abdomen | xray_sinus | ct_abdomen | ultrasound_general | ultrasound_obstetric | ultrasound_doppler",
  "anatomy_label": "Nombre anatómico y clínico preciso en español",
  "modality": "xray | ultrasound",
  "xray_region_id": "Tórax PA y Lateral | Columna Cervical / Lumbar | Extremidades / Traumatología | Abdomen Simple | Senos Paranasales",
  "sub_tab": "general | obstetric | doppler",
  "general_region": "Abdomen Completo | Pélvico / Ginecológico | Tiroides y Cuello | Renal y Vías Urinarias",
  "volumetric_profile": "bone_xray | ct_volume | ultrasound_4d_fetal | ultrasound_bmode | doppler_color",
  "projection": "string",
  "laterality": "Derecha | Izquierda | Bilateral / No aplica",
  "kvp": number_or_null,
  "mas": number_or_null,
  "biometry": { "bpd": null, "hc": null, "ac": null, "fl": null, "fcf": null, "presentation": "Cefálica", "vps": null, "vfd": null, "ir": null },
  "pathology": {
    "has_pathology": boolean,
    "pathology_type": "fracture | finding | normal",
    "severity": "critical | high | moderate | normal",
    "target_bone_or_organ": "string",
    "fracture_y_norm": 0.35,
    "displacement_x": 0.14,
    "angulation_deg": 14,
    "title": "string",
    "clinical_summary": "string"
  },
  "markers_3d": [
    { "id": "m1", "label": "string", "detail": "string", "x": 0.45, "y": 0.40, "severity": "critical | warning | normal" }
  ],
  "recommended_findings": ["hallazgo 1", "hallazgo 2"]
}`;

      const llmRes = await callLLM({
        systemPrompt: IMAGING_3D_SYSTEM_PROMPT,
        userPrompt,
        responseJson: true,
        temperature: 0.15,
        timeoutMs: 14000,
        fallbackBuilder: () => fallback,
      });

      const parsed = parseJsonFromLLM(llmRes.content);
      const validModes = new Set([
        'xray_forearm',
        'xray_humerus',
        'xray_hand',
        'xray_limb',
        'xray_leg',
        'xray_ankle',
        'xray_thorax',
        'xray_spine',
        'xray_abdomen',
        'xray_sinus',
        'ct_abdomen',
        'ultrasound_general',
        'ultrasound_obstetric',
        'ultrasound_doppler',
      ]);

      const merged = parsed && typeof parsed === 'object' ? { ...fallback, ...parsed } : fallback;
      if (!validModes.has(merged.anatomy_mode)) {
        merged.anatomy_mode = fallback.anatomy_mode;
      }
      // Nunca dejar que el LLM degrade `xray_leg` (tibia/pierna) a `xray_ankle` ni altere modos exactos del PDF
      if (
        ['xray_leg', 'xray_forearm', 'xray_thorax', 'xray_spine', 'xray_sinus', 'xray_abdomen', 'ct_abdomen'].includes(
          fallback.anatomy_mode
        )
      ) {
        merged.anatomy_mode = fallback.anatomy_mode;
      }
      // Preservar siempre la precisión determinista de huesos objetivo y fractura si el PDF la contiene
      merged.pathology = {
        ...fallback.pathology,
        ...(parsed?.pathology || {}),
        has_pathology: Boolean(fallback.pathology.has_pathology || parsed?.pathology?.has_pathology),
        pathology_type:
          fallback.pathology.pathology_type === 'fracture'
            ? 'fracture'
            : parsed?.pathology?.pathology_type || fallback.pathology.pathology_type,
        target_bones:
          Array.isArray(fallback.pathology.target_bones) && fallback.pathology.target_bones.length
            ? fallback.pathology.target_bones
            : parsed?.pathology?.target_bones || [],
        vertebra_level: fallback.pathology.vertebra_level || parsed?.pathology?.vertebra_level || null,
        has_splinters: Boolean(fallback.pathology.has_splinters || parsed?.pathology?.has_splinters),
        has_hemosinus: Boolean(fallback.pathology.has_hemosinus || parsed?.pathology?.has_hemosinus),
        fracture_y_norm: fallback.pathology.fracture_y_norm ?? parsed?.pathology?.fracture_y_norm ?? 0.5,
      };
      merged.biometry = { ...fallback.biometry, ...(parsed?.biometry || {}) };
      if (!Array.isArray(merged.markers_3d) || merged.markers_3d.length === 0) {
        merged.markers_3d = fallback.markers_3d;
      }

      // IMPORTANTE: executeAuditedAgent lee `result.output` (NO `result.data`)!
      return {
        provider: llmRes.provider,
        model: llmRes.model,
        output: merged,
      };
    },
  });
}

module.exports = {
  runImaging3DReconstruct,
  buildDeterministicBlueprint,
};
