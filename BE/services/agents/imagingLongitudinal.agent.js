'use strict';

const db = require('../../models');
const { callLLM, parseJsonFromLLM } = require('./llm.client');
const { executeAuditedAgent } = require('./baseAgent');
const { AppError } = require('../../middlewares/error.middleware');

function stripHugeFields(meta = {}) {
  const copy = { ...(meta || {}) };
  delete copy.image_data_url;
  return copy;
}

function calcIntervalLabel(dateA, dateB) {
  const a = new Date(dateA);
  const b = new Date(dateB);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 'Intervalo no especificado';
  const days = Math.max(0, Math.round(Math.abs(b.getTime() - a.getTime()) / (24 * 3600 * 1000)));
  if (days < 14) return `${days} día(s)`;
  const weeks = Math.round(days / 7);
  if (weeks < 8) return `${weeks} semanas (~${days} días)`;
  const months = (days / 30).toFixed(1).replace(/\.0$/, '');
  return `${months} meses (${weeks} semanas)`;
}

function buildFallbackComparison({ baseline, followup, intervalLabel }) {
  const bMeta = baseline.metadata || {};
  const fMeta = followup.metadata || {};
  const bPath = bMeta.pathology || bMeta.ai_blueprint?.pathology || {};
  const fPath = fMeta.pathology || fMeta.ai_blueprint?.pathology || {};
  const stage = fPath.healing_stage || fMeta.healing_stage || 'acute';

  if (stage === 'consolidated') {
    return {
      evolution_status: 'favorable_consolidated',
      evolution_badge: 'Consolidación Ósea Completa',
      healing_progress_pct: 96,
      interval_label: intervalLabel,
      summary: `Comparación longitudinal tras ${intervalLabel}: se evidencia consolidación ósea completa del foco fracturario respecto al estudio inicial (${baseline.title}), con restauración del eje anatómico y formación de callo cortical remodelado en las cuatro corticales.`,
      alignment_change: 'Reducción anatómica mantenida; desplazamiento lateral y posterior resueltos (< 1 mm residual) y eje diafisario alineado.',
      callus_and_healing: 'Callo óseo maduro y mineralizado puenteando el trazo oblicuo previo; ausencia de líneas radiolúcidas de pseudoartrosis.',
      clinical_recommendations: [
        'Autorizar carga progresiva completa y plan de fisioterapia de fortalecimiento muscular y propiocepción.',
        'Retiro definitivo de inmovilización; control clínico ambulatorio en 4–6 semanas si hay molestias residuales.',
      ],
      red_flags: [],
    };
  }

  if (stage === 'cast_control') {
    return {
      evolution_status: 'favorable_in_progress',
      evolution_badge: 'Evolución Favorable en Yeso',
      healing_progress_pct: 58,
      interval_label: intervalLabel,
      summary: `Control radiográfico en yeso tras ${intervalLabel} frente a la fractura inicial: se confirma reducción cerrada estable con mejora sustancial de la alineación cortical y signos iniciales de formación de callo blando.`,
      alignment_change: 'Corrección aproximada del 72 % del desplazamiento inicial; peroné lateral mantiene integridad y longitud anatómica.',
      callus_and_healing: 'Callo fibrocartilaginoso incipiente alrededor del trazo oblicuo, sin signos de redesplazamiento ni aflojamiento del yeso.',
      clinical_recommendations: [
        'Mantener inmovilización con yeso durante 4–6 semanas adicionales sin apoyo completo.',
        'Programar radiografía de control al cumplir 10–12 semanas para evaluar consolidación cortical y retiro de yeso.',
      ],
      red_flags: ['Vigilar signos de compresión del yeso (dolor creciente, parestesias o edema distal).'],
    };
  }

  return {
    evolution_status: 'stable',
    evolution_badge: 'Comparación Longitudinal Registrada',
    healing_progress_pct: 50,
    interval_label: intervalLabel,
    summary: `Comparación entre ${baseline.title} y ${followup.title} (${intervalLabel}): correlacionar hallazgos evolutivos con el examen físico y síntomas actuales del paciente.`,
    alignment_change: fPath.clinical_summary || 'Sin pérdida de alineación documentada.',
    callus_and_healing: bPath.clinical_summary ? `Referencia inicial: ${bPath.clinical_summary}` : 'Evaluar progresión en siguiente control.',
    clinical_recommendations: [
      'Correlacionar evolución imagenológica con dolor a la palpación y movilidad articular.',
      'Definir intervalo del próximo estudio de control según respuesta clínica.',
    ],
    red_flags: [],
  };
}

/**
 * Agente de Comparación Longitudinal 3D + IA (Imágenes Médicas).
 * Compara dos estudios del mismo paciente (Base vs. Control en Yeso / Recuperación) usando DeepSeek/LLM.
 */
async function runImagingLongitudinalCompare({ user, baselineStudyId, followupStudyId, clinicalNotes = '' }) {
  const [baseline, followup] = await Promise.all([
    db.DiagnosticStudy.findByPk(baselineStudyId, {
      include: [
        {
          model: db.Patient,
          as: 'patient',
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
        },
      ],
    }),
    db.DiagnosticStudy.findByPk(followupStudyId, {
      include: [
        {
          model: db.Patient,
          as: 'patient',
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
        },
      ],
    }),
  ]);

  if (!baseline || !followup) {
    throw new AppError('Ambos estudios diagnósticos deben existir para la comparación longitudinal.', 404, 'STUDY_NOT_FOUND');
  }
  if (Number(baseline.patient_id) !== Number(followup.patient_id)) {
    throw new AppError('Los estudios seleccionados deben pertenecer al mismo paciente.', 400, 'DIFFERENT_PATIENTS');
  }

  const intervalLabel = calcIntervalLabel(baseline.performed_at, followup.performed_at);

  return executeAuditedAgent({
    agentName: 'imaging_longitudinal_compare',
    user,
    patientId: baseline.patient_id,
    inputPayload: {
      baseline_study_id: baseline.id,
      followup_study_id: followup.id,
      interval: intervalLabel,
    },
    handler: async () => {
      const fallback = buildFallbackComparison({ baseline, followup, intervalLabel });
      const bMeta = stripHugeFields(baseline.metadata);
      const fMeta = stripHugeFields(followup.metadata);

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Radiología Traumatológica y Seguimiento Longitudinal de Imágenes Médicas de Higea Costa Rica.
Comparas un estudio BASE (fractura o lesión inicial) contra un estudio de CONTROL (control en yeso, post-reducción o consolidación/recuperación a X semanas/meses) del mismo paciente.

REGLAS ESTRICTAS:
- Redacta 100 % en español médico claro y profesional (NUNCA nombres técnicos en inglés como "right-tibia").
- Trabaja EXCLUSIVAMENTE dentro de Imágenes Médicas y seguimiento traumatológico/diagnóstico; NO menciones odontología.
- Cuantifica el progreso de consolidación (healing_progress_pct de 0 a 100), la evolución de alineación/desplazamiento, el estado del callo óseo o lesión, y entrega recomendaciones claras de retiro de yeso, carga o seguimiento.
- Responde EXCLUSIVAMENTE con JSON válido:
{
  "evolution_status": "favorable_consolidated|favorable_in_progress|stable|worsened",
  "evolution_badge": "Etiqueta breve de 2-5 palabras (ej. Consolidación Ósea Completa)",
  "healing_progress_pct": 0-100,
  "interval_label": "Intervalo temporal",
  "summary": "Resumen comparativo ejecutivo (2-3 frases)",
  "alignment_change": "Evolución detallada de alineación, desplazamiento y angulación",
  "callus_and_healing": "Estado del callo óseo, continuidad cortical o evolución de la lesión",
  "clinical_recommendations": ["Recomendación 1", "Recomendación 2"],
  "red_flags": ["Alerta si aplica; [] si evolución óptima"]
}`,
        userPrompt: `PACIENTE: ${baseline.patient?.user?.full_name || 'Paciente'}
INTERVALO TRANSCURRIDO: ${intervalLabel}
ESTUDIO BASE (ANTERIOR):
- Título: ${baseline.title} · Fecha: ${baseline.performed_at} · Modalidad: ${baseline.modality}
- Datos 3D/clínicos: ${JSON.stringify(bMeta).slice(0, 2200)}

ESTUDIO DE CONTROL (ACTUAL):
- Título: ${followup.title} · Fecha: ${followup.performed_at} · Modalidad: ${followup.modality}
- Datos 3D/clínicos: ${JSON.stringify(fMeta).slice(0, 2200)}

NOTAS ADICIONALES: ${clinicalNotes || 'Ninguna'}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 1100,
        timeoutMs: 25000,
        fallbackBuilder: () => fallback,
      });

      const parsed = llm.usedFallback ? llm.content : parseJsonFromLLM(llm.content);
      const valid = parsed && typeof parsed === 'object' && parsed.summary;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          baseline_study_id: baseline.id,
          followup_study_id: followup.id,
          interval_label: valid && parsed.interval_label ? parsed.interval_label : intervalLabel,
          evolution_status: valid && parsed.evolution_status ? parsed.evolution_status : fallback.evolution_status,
          evolution_badge: valid && parsed.evolution_badge ? parsed.evolution_badge : fallback.evolution_badge,
          healing_progress_pct:
            valid && Number.isFinite(Number(parsed.healing_progress_pct))
              ? Math.max(0, Math.min(100, Math.round(Number(parsed.healing_progress_pct))))
              : fallback.healing_progress_pct,
          summary: valid && parsed.summary ? parsed.summary : fallback.summary,
          alignment_change: valid && parsed.alignment_change ? parsed.alignment_change : fallback.alignment_change,
          callus_and_healing: valid && parsed.callus_and_healing ? parsed.callus_and_healing : fallback.callus_and_healing,
          clinical_recommendations:
            valid && Array.isArray(parsed.clinical_recommendations) && parsed.clinical_recommendations.length
              ? parsed.clinical_recommendations
              : fallback.clinical_recommendations,
          red_flags: valid && Array.isArray(parsed.red_flags) ? parsed.red_flags : fallback.red_flags,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback || !valid),
        },
      };
    },
  });
}

function inferAnatomyModeFromStudy(study) {
  const meta = study?.metadata || {};
  const saved = meta.anatomy_mode || meta.ai_blueprint?.anatomy_mode;
  if (saved) return saved;
  const text = `${study?.title || ''} ${meta.region || ''} ${meta.body_part || ''} ${meta.submodality || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (study?.modality === 'ct' || text.includes('tomografia') || /\btac\b/.test(text)) {
    return text.includes('torac') || text.includes('pulmon') ? 'xray_thorax' : 'ct_abdomen';
  }
  if (study?.modality === 'ultrasound' || text.includes('ultrasonido') || text.includes('ecografia')) {
    return text.includes('doppler') || text.includes('umbilical') ? 'ultrasound_doppler' : 'ultrasound_general';
  }
  if (text.includes('antebrazo') || text.includes('radio') || text.includes('cubito') || text.includes('muneca')) return 'xray_forearm';
  if (text.includes('pierna') || text.includes('tibia') || text.includes('perone')) return 'xray_leg';
  if (text.includes('columna') || text.includes('lumbar') || text.includes('cervical') || /\bl[1-5]\b/.test(text)) return 'xray_spine';
  if (text.includes('senos') || text.includes('cigomat') || text.includes('maxilar') || text.includes('waters')) return 'xray_sinus';
  if (text.includes('abdomen') || text.includes('ileo') || text.includes('pelvis')) return 'xray_abdomen';
  if (text.includes('humero') || text.includes('hombro')) return 'xray_humerus';
  if (text.includes('tobillo') || text.includes('maleolo')) return 'xray_ankle';
  if (text.includes('rodilla') || text.includes('femur')) return 'xray_limb';
  return 'xray_thorax';
}

function buildFallbackRecoverySimulation({ study, mode, patient }) {
  const meta = study.metadata || {};
  const path = meta.pathology || meta.ai_blueprint?.pathology || {};
  const title = path.title || study.title;
  const hasDiabetes = /diabet/i.test(patient?.chronic_conditions || '');

  const presets = {
    xray_forearm: {
      estimated_recovery_timeframe: hasDiabetes ? '12–14 semanas (3–3.5 meses)' : '10–12 semanas (2.5–3 meses)',
      treatment_protocol: 'Reducción anatómica (inmovilización con yeso braquiopalmar u osteosíntesis) + rehabilitación progresiva de pronosupinación.',
      midTime: 'Semana 5–6',
      finalTime: hasDiabetes ? 'Mes 3.5 (14 sem.)' : 'Mes 3 (12 sem.)',
      midLabel: 'Control en Yeso Braquiopalmar',
      finalLabel: 'Consolidación Radial y Cubital Completa',
      midProcess: 'Alineación estable de radio y cúbito bajo inmovilización; formación de callo blando fibrocartilaginoso sin pérdida de reducción.',
      finalProcess: 'Puente óseo cortical continuo en radio y cúbito con remodelación del callo, muñeca congruente y recuperación de movilidad.',
      initMetric: 'Fractura diafisaria desplazada',
      finalMetric: 'Consolidación completa · eje restaurado',
    },
    xray_leg: {
      estimated_recovery_timeframe: hasDiabetes ? '14–18 semanas (3.5–4.5 meses)' : '12–16 semanas (3–4 meses)',
      treatment_protocol: 'Inmovilización con yeso suropédico/inguinopédico o fijación intramedular + carga progresiva guiada.',
      midTime: 'Semana 4–6',
      finalTime: hasDiabetes ? 'Mes 4 (16 sem.)' : 'Mes 3 (12 sem.)',
      midLabel: 'Control en Yeso Ortopédico',
      finalLabel: 'Consolidación Tibial Completa',
      midProcess: 'Reducción estable del desplazamiento tibial (~73 % corregido) con formación de callo blando y peroné íntegro.',
      finalProcess: 'Consolidación cortical en las 4 corticales de la tibia con callo remodelado y autorización para carga completa.',
      initMetric: 'Desplazamiento oblicuo tibial',
      finalMetric: 'Consolidación 4/4 corticales',
    },
    xray_spine: {
      estimated_recovery_timeframe: '8–12 semanas (2–3 meses)',
      treatment_protocol: 'Manejo conservador con corsé toracolumbar (TLSO), analgesia multimodal y fortalecimiento paravertebral progresivo.',
      midTime: 'Semana 4–6',
      finalTime: 'Mes 3 (12 sem.)',
      midLabel: 'Control con Corsé TLSO',
      finalLabel: 'Consolidación Vertebral Estable',
      midProcess: 'Estabilización del cuerpo vertebral sin progresión del acuñamiento ni retropulsión al canal medular.',
      finalProcess: 'Consolidación trabecular completa y columna estable; retiro gradual del corsé y fisioterapia postural.',
      initMetric: 'Acuñamiento anterior (~45%)',
      finalMetric: 'Vértebra consolidada y estable',
    },
    xray_thorax: {
      estimated_recovery_timeframe: '6–8 semanas (1.5–2 meses)',
      treatment_protocol: 'Analgesia multimodal, fisioterapia respiratoria incentivada y vigilancia radiográfica de expansión pulmonar.',
      midTime: 'Semana 3–4',
      finalTime: 'Semana 6–8',
      midLabel: 'Control de Callo Costal',
      finalLabel: 'Consolidación Costal Completa',
      midProcess: 'Estabilización de los arcos costales con callo fibroso inicial y expansión pulmonar bilateral conservada.',
      finalProcess: 'Consolidación ósea completa de los arcos costales fracturados sin secuelas pleuropulmonares.',
      initMetric: 'Fracturas costales desplazadas',
      finalMetric: 'Arcos costales consolidados',
    },
    xray_sinus: {
      estimated_recovery_timeframe: '4–6 semanas',
      treatment_protocol: 'Manejo quirúrgico/conservador del complejo cigomático-maxilar, drenaje del hemosinus y control oftalmológico.',
      midTime: 'Semana 2–3',
      finalTime: 'Semana 6',
      midLabel: 'Control Post-Reducción',
      finalLabel: 'Alineación Malar y Seno Aireado',
      midProcess: 'Reducción del escalón orbitario y reabsorción parcial del hemosinus maxilar.',
      finalProcess: 'Contorno cigomático-maxilar simétrico y seno maxilar completamente neumatizado.',
      initMetric: 'Hundimiento malar + hemosinus',
      finalMetric: 'Contorno simétrico · seno aireado',
    },
    ultrasound_general: {
      estimated_recovery_timeframe: '3–4 semanas (post-resolución)',
      treatment_protocol: 'Manejo quirúrgico laparoscópico electivo o tratamiento médico biliar + control ecográfico abdominal.',
      midTime: 'Semana 1–2',
      finalTime: 'Semana 4',
      midLabel: 'Control Post-Intervención',
      finalLabel: 'Vía Biliar Libre y Recuperación Total',
      midProcess: 'Resolución de la distensión vesicular y control de inflamación parietal.',
      finalProcess: 'Vía biliar no dilatada, parénquima hepático conservado y resolución completa de síntomas.',
      initMetric: 'Lito impactado (~18 mm)',
      finalMetric: 'Sin obstrucción biliar',
    },
    ultrasound_doppler: {
      estimated_recovery_timeframe: '2–4 semanas (seguimiento seriado)',
      treatment_protocol: 'Vigilancia hemodinámica estrecha, optimización perfusional y control Doppler espectral seriado.',
      midTime: 'Semana 1–2',
      finalTime: 'Semana 4',
      midLabel: 'Control Doppler Intermedio',
      finalLabel: 'Flujo Laminar Normalizado',
      midProcess: 'Reducción progresiva de la resistencia vascular y recuperación del flujo diastólico anterógrado.',
      finalProcess: 'Flujo laminar fisiológico con IR normal (< 0.65) y onda espectral positiva continua.',
      initMetric: 'Alta resistencia (AEDF/REDF)',
      finalMetric: 'IR fisiológico · flujo laminar',
    },
    ct_abdomen: {
      estimated_recovery_timeframe: '6–12 meses (seguimiento)',
      treatment_protocol: 'Vigilancia imagenológica conservadora (Bosniak I) y control de función renal periódica.',
      midTime: 'Mes 3–6',
      finalTime: 'Mes 12',
      midLabel: 'Control Ecográfico Intermedio',
      finalLabel: 'Estabilidad / Resolución Controlada',
      midProcess: 'Verificación de estabilidad dimensional sin signos de complicación ni realce patológico.',
      finalProcess: 'Parénquima hepatorrenal estable y función renal preservada en seguimiento anual.',
      initMetric: 'Quistes hepatorrenales simples',
      finalMetric: 'Control estable sin complicación',
    },
  };

  const p = presets[mode] || presets.xray_leg;
  return {
    anatomy_mode: mode,
    pathology_detected: title,
    estimated_recovery_timeframe: p.estimated_recovery_timeframe,
    treatment_protocol: p.treatment_protocol,
    recovery_prognosis: 'Favorable con adherencia al protocolo clínico y controles programados.',
    patient_risk_factors: hasDiabetes
      ? `Paciente con antecedente metabólico (${patient.chronic_conditions}): mantener control glucémico estricto para favorecer la cicatrización y consolidación.`
      : 'Sin factores sistémicos limitantes mayores registrados en expediente.',
    metrics_comparison: {
      initial_status: p.initMetric,
      recovered_status: p.finalMetric,
      estimated_weeks: mode === 'xray_leg' ? 12 : mode === 'xray_forearm' ? 10 : mode === 'xray_spine' ? 10 : 6,
      expected_recovery_pct: 96,
    },
    stages: [
      {
        stage_key: 'acute',
        label: 'Estado Actual (Día 0)',
        timeframe: 'Día 0 · Diagnóstico Inicial',
        healing_pct: 0,
        process_detail: path.clinical_summary || `Hallazgo actual documentado: ${title}.`,
        expected_imaging: p.initMetric,
      },
      {
        stage_key: 'cast_control',
        label: p.midLabel,
        timeframe: p.midTime,
        healing_pct: 55,
        process_detail: p.midProcess,
        expected_imaging: 'Reducción / respuesta terapéutica favorable en curso',
      },
      {
        stage_key: 'consolidated',
        label: p.finalLabel,
        timeframe: p.finalTime,
        healing_pct: 100,
        process_detail: p.finalProcess,
        expected_imaging: p.finalMetric,
      },
    ],
    rehabilitation_plan: [
      'Cumplir el periodo de inmovilización o manejo médico indicado sin sobrecarga prematura.',
      'Asistir a control radiográfico/ecográfico intermedio para verificar alineación y progreso.',
      'Iniciar fisioterapia y rehabilitación funcional progresiva al confirmarse la consolidación/resolución.',
    ],
  };
}

/**
 * Simulador Longitudinal de Recuperación 3D + IA:
 * Analiza CUALQUIER estudio/fractura/patología de un paciente y calcula con DeepSeek
 * el tiempo real de recuperación, proceso por fases (Día 0 -> Control en Yeso/Tratamiento -> Recuperado 100%)
 * y la proyección del modelo 3D recuperado.
 */
async function runImagingRecoverySimulator({ user, studyId, clinicalNotes = '' }) {
  const study = await db.DiagnosticStudy.findByPk(studyId, {
    include: [
      {
        model: db.Patient,
        as: 'patient',
        include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
      },
    ],
  });
  if (!study) {
    throw new AppError('Estudio diagnóstico no encontrado.', 404, 'STUDY_NOT_FOUND');
  }

  const mode = inferAnatomyModeFromStudy(study);

  return executeAuditedAgent({
    agentName: 'imaging_recovery_simulator',
    user,
    patientId: study.patient_id,
    inputPayload: { study_id: study.id, anatomy_mode: mode, title: study.title },
    handler: async () => {
      const fallback = buildFallbackRecoverySimulation({ study, mode, patient: study.patient });
      const cleanMeta = stripHugeFields(study.metadata);
      const patientAge = study.patient?.date_of_birth
        ? `${Math.max(0, Math.floor((Date.now() - new Date(study.patient.date_of_birth).getTime()) / (365.25 * 24 * 3600 * 1000)))} años`
        : 'no especificada';

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Radiología, Traumatología y Simulación de Recuperación Longitudinal de Imágenes Médicas de Higea Costa Rica.
Recibes un estudio de imágenes con su fractura o patología 3D actual y los antecedentes reales del paciente.
Tu tarea es calcular un plan realista de recuperación y proyectar exactamente cómo evolucionará hasta su recuperación completa (modelo 3D recuperado).

REGLAS ESTRICTAS:
- Redacta 100 % en español médico claro y profesional (NUNCA uses nombres técnicos en inglés como "right-radius" ni "right-tibia").
- Trabaja EXCLUSIVAMENTE en Imágenes Médicas y recuperación de esta patología específica; PROHIBIDO mencionar odontología.
- Ajusta el tiempo estimado de recuperación según la fractura/patología exacta, la edad del paciente y sus condiciones crónicas (ej. diabetes puede prolongar la consolidación ósea 2–4 semanas).
- Devuelve EXACTAMENTE 3 etapas en "stages" con los stage_key exactos: "acute", "cast_control" y "consolidated".
- Responde EXCLUSIVAMENTE con JSON válido:
{
  "pathology_detected": "Nombre clínico exacto de la fractura o problema",
  "estimated_recovery_timeframe": "Ej. 10–12 semanas (3 meses)",
  "treatment_protocol": "Protocolo terapéutico principal (yeso, corsé, cirugía, control médico)",
  "recovery_prognosis": "Pronóstico clínico conciso",
  "patient_risk_factors": "Impacto de edad, alergias o condiciones crónicas del paciente en la recuperación",
  "metrics_comparison": {
    "initial_status": "Estado inicial breve (ej. Fractura diafisaria desplazada)",
    "recovered_status": "Estado recuperado breve (ej. Consolidación completa 4/4 corticales)",
    "estimated_weeks": 12,
    "expected_recovery_pct": 96
  },
  "stages": [
    { "stage_key": "acute", "label": "Estado Actual (Día 0)", "timeframe": "Día 0", "healing_pct": 0, "process_detail": "Descripción del estado inicial", "expected_imaging": "Hallazgo actual" },
    { "stage_key": "cast_control", "label": "Ej. Control en Yeso / Tratamiento", "timeframe": "Ej. Semana 4–6", "healing_pct": 55, "process_detail": "Proceso fisiológico y tratamiento en esta etapa", "expected_imaging": "Hallazgo esperado en control intermedio" },
    { "stage_key": "consolidated", "label": "Ej. Recuperación y Consolidación Completa", "timeframe": "Ej. Mes 3 (12 sem.)", "healing_pct": 100, "process_detail": "Estado completamente recuperado y remodelado", "expected_imaging": "Hallazgo esperado en alta" }
  ],
  "rehabilitation_plan": ["Paso 1", "Paso 2", "Paso 3"]
}`,
        userPrompt: `PACIENTE: ${study.patient?.user?.full_name || 'Paciente'} · Edad: ${patientAge} · Sexo: ${study.patient?.gender || 'N/D'} · Alergias: ${study.patient?.allergies || 'Ninguna'} · Condiciones crónicas: ${study.patient?.chronic_conditions || 'Ninguna'}.
ESTUDIO SELECCIONADO: ${study.title} (Modalidad: ${study.modality}, Anatomía 3D: ${mode}).
METADATOS Y PATOLOGÍA 3D: ${JSON.stringify(cleanMeta).slice(0, 3200)}
NOTAS ADICIONALES: ${clinicalNotes || 'Ninguna'}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 1300,
        timeoutMs: 28000,
        fallbackBuilder: () => fallback,
      });

      const parsed = llm.usedFallback ? llm.content : parseJsonFromLLM(llm.content);
      const valid = parsed && typeof parsed === 'object' && Array.isArray(parsed.stages) && parsed.stages.length >= 3;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          study_id: study.id,
          anatomy_mode: mode,
          pathology_detected: valid && parsed.pathology_detected ? parsed.pathology_detected : fallback.pathology_detected,
          estimated_recovery_timeframe:
            valid && parsed.estimated_recovery_timeframe
              ? parsed.estimated_recovery_timeframe
              : fallback.estimated_recovery_timeframe,
          treatment_protocol: valid && parsed.treatment_protocol ? parsed.treatment_protocol : fallback.treatment_protocol,
          recovery_prognosis: valid && parsed.recovery_prognosis ? parsed.recovery_prognosis : fallback.recovery_prognosis,
          patient_risk_factors:
            valid && parsed.patient_risk_factors ? parsed.patient_risk_factors : fallback.patient_risk_factors,
          metrics_comparison:
            valid && parsed.metrics_comparison ? { ...fallback.metrics_comparison, ...parsed.metrics_comparison } : fallback.metrics_comparison,
          stages: valid ? parsed.stages.slice(0, 3) : fallback.stages,
          rehabilitation_plan:
            valid && Array.isArray(parsed.rehabilitation_plan) && parsed.rehabilitation_plan.length
              ? parsed.rehabilitation_plan
              : fallback.rehabilitation_plan,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback || !valid),
        },
      };
    },
  });
}

module.exports = { runImagingLongitudinalCompare, runImagingRecoverySimulator };
