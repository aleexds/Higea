'use strict';

const db = require('../../models');
const { callLLM, parseJsonFromLLM } = require('./llm.client');
const { executeAuditedAgent } = require('./baseAgent');
const { AppError } = require('../../middlewares/error.middleware');

const PLAIN_TEXT_SPANISH_RULES = `
REGLAS ESTRICTAS DE FORMATO Y ORTOGRAFÍA EN ESPAÑOL:
- Redacta EXCLUSIVAMENTE en texto plano profesional (PROHIBIDO usar Markdown: sin #, **, *, _, |, ---, backticks ni emojis).
- Cumple estrictamente las reglas ortográficas del español (RAE): tildes/acentos correctos, signos de apertura y cierre (¿?, ¡!), concordancia y puntuación impecable.`;

function sanitizePlain(raw = '') {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/```[\s\S]*?```/g, (b) => b.replace(/```[a-zA-Z]*\n?|```/g, ''))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(?:^|\n)\s*#{1,6}\s+/g, '\n')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^\s*>\s*/gm, '')
    .replace(/[⚠️✅❌🔹🔸📌📋]/gu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Catálogo de 14 animaciones biomecánicas 3D exactas soportadas por el motor PhysioAnatomy3DCanvas.
 * Cada clave define además su postura clínica natural ('standing' o 'supine' en colchoneta).
 */
const EXERCISE_ANIMATION_CATALOG = {
  knee_flexion: { posture: 'supine', focus: 'Rodilla', desc: 'Flexo-extensión de rodilla en colchoneta (deslizamiento de talón)' },
  straight_leg_raise: { posture: 'supine', focus: 'Cuádriceps / Cadera', desc: 'Elevación de pierna recta en supino' },
  functional_squat: { posture: 'standing', focus: 'Rodilla / Cadera', desc: 'Sentadilla funcional excéntrica controlada' },
  calf_raise: { posture: 'standing', focus: 'Pantorrilla / Tobillo', desc: 'Elevación de talones de pie (fortalecimiento sural)' },
  ankle_dorsiflexion: { posture: 'supine', focus: 'Tobillo', desc: 'Dorsiflexión y plantiflexión activa de tobillo en colchoneta' },
  hip_abduction: { posture: 'standing', focus: 'Cadera / Glúteo medio', desc: 'Abducción lateral de cadera de pie' },
  lumbar_bridge: { posture: 'supine', focus: 'Columna Lumbar / Glúteos', desc: 'Puente glúteo y estabilización lumbar en colchoneta' },
  knee_to_chest: { posture: 'supine', focus: 'Columna Lumbar / Cadera', desc: 'Estiramiento rodilla al pecho en decúbito supino' },
  cervical_mobility: { posture: 'standing', focus: 'Columna Cervical', desc: 'Movilidad cervical suave (inclinación y rotación controlada)' },
  shoulder_abduction: { posture: 'standing', focus: 'Hombro', desc: 'Abducción escapular de hombro' },
  shoulder_flexion: { posture: 'standing', focus: 'Hombro', desc: 'Flexión anterior activa de hombro' },
  elbow_flexion: { posture: 'standing', focus: 'Codo', desc: 'Flexo-extensión activa de codo' },
  forearm_pronosupination: { posture: 'standing', focus: 'Antebrazo / Codo', desc: 'Pronosupinación axial de antebrazo con codo a 90 grados' },
  wrist_flexion: { posture: 'standing', focus: 'Muñeca', desc: 'Flexo-extensión activa de muñeca con codo flexionado' },
};

const VALID_EXERCISE_KEYS = Object.keys(EXERCISE_ANIMATION_CATALOG);

function inferSideCode(sideStr = '', affectedSide = 'Derecho') {
  const s = `${sideStr || ''} ${affectedSide || ''}`.toLowerCase();
  if (/bilateral|ambos|ambas/.test(s)) return 'bilateral';
  if (/izquierd|left/.test(s)) return 'left';
  return 'right';
}

function normalizeMotionSpec(rawSpec, exerciseKey, sideCode) {
  const cat = EXERCISE_ANIMATION_CATALOG[exerciseKey] || EXERCISE_ANIMATION_CATALOG.knee_flexion;
  const posture = rawSpec?.posture === 'supine' || rawSpec?.posture === 'standing' ? rawSpec.posture : cat.posture;
  const side = ['right', 'left', 'bilateral'].includes(rawSpec?.side) ? rawSpec.side : sideCode;
  const tempo_sec = Math.max(1.8, Math.min(7, Number(rawSpec?.tempo_sec) || 3.4));
  const keyframes = rawSpec?.keyframes && typeof rawSpec.keyframes === 'object' ? rawSpec.keyframes : null;
  return {
    posture,
    side,
    tempo_sec,
    focus_bone: typeof rawSpec?.focus_bone === 'string' ? rawSpec.focus_bone : null,
    keyframes,
  };
}

/**
 * Construye un plan determinístico inteligente adaptado a las zonas de dolor reales del paciente
 * como respaldo si el proveedor LLM no responde.
 */
function buildTargetedFallback({ patient, diagnosis, affectedSide, evaRest, evaLoad, painZones = [] }) {
  const sideCode = inferSideCode(affectedSide, affectedSide);
  const text = `${diagnosis || ''} ${painZones.map((z) => `${z.zone_id} ${z.label}`).join(' ')}`.toLowerCase();
  const exercises = [];

  if (/elbow|codo|antebrazo|radio|cubit|cúbito|forearm/.test(text)) {
    exercises.push(
      {
        exercise_key: 'forearm_pronosupination',
        name: 'Pronosupinación Activa de Antebrazo',
        target_joint: `Antebrazo y Codo (${affectedSide || 'Derecho'})`,
        side: sideCode,
        sets: 3,
        reps: 12,
        hold_sec: 3,
        frequency: '2 veces al día',
        load: 'Sin carga / bastón ligero',
        phase: 'Fase 2 · Movilidad Articular',
        clinical_rationale: 'Recupera la rotación radiocubital y disminuye la rigidez articular tras inmovilización.',
        notes: 'Mantener el codo pegado al torso a 90 grados y girar palma arriba y abajo sin dolor agudo.',
      },
      {
        exercise_key: 'elbow_flexion',
        name: 'Flexo-extensión Activa Controlada de Codo',
        target_joint: `Codo (${affectedSide || 'Derecho'})`,
        side: sideCode,
        sets: 3,
        reps: 12,
        hold_sec: 2,
        frequency: 'Diario',
        load: 'Peso corporal / mancuerna 0.5 kg',
        phase: 'Fase 2 · Rango de Movimiento',
        clinical_rationale: 'Restaura el arco completo de flexo-extensión del codo de forma progresiva.',
        notes: 'Subir en 2 segundos y bajar controlando en 3 segundos sin encoger el hombro.',
      }
    );
  }
  if (/wrist|muñeca/.test(text)) {
    exercises.push({
      exercise_key: 'wrist_flexion',
      name: 'Movilización Activa de Flexo-extensión de Muñeca',
      target_joint: `Muñeca (${affectedSide || 'Derecho'})`,
      side: sideCode,
      sets: 3,
      reps: 15,
      hold_sec: 2,
      frequency: '2 veces al día',
      load: 'Sin peso',
      phase: 'Fase 2 · Control Distal',
      clinical_rationale: 'Alivia la sobrecarga carpiana y mejora la movilidad funcional para actividades diarias.',
      notes: 'Ejecutar movimientos lentos evitando desviaciones bruscas.',
    });
  }
  if (/shoulder|hombro/.test(text)) {
    exercises.push({
      exercise_key: 'shoulder_abduction',
      name: 'Abducción Escapular Controlada de Hombro',
      target_joint: `Hombro (${affectedSide || 'Derecho'})`,
      side: sideCode,
      sets: 3,
      reps: 10,
      hold_sec: 2,
      frequency: 'Diario',
      load: 'Peso corporal',
      phase: 'Fase 2 · Descarga Escapular',
      clinical_rationale: 'Reduce tensión compensatoria del trapecio superior y estabiliza el manguito rotador.',
      notes: 'Elevar el brazo suavemente sin superar el umbral de dolor.',
    });
  }
  if (/knee|rodilla|tibia|pierna/.test(text)) {
    exercises.push(
      {
        exercise_key: 'knee_flexion',
        name: 'Deslizamiento de Talón en Colchoneta (Flexión de Rodilla)',
        target_joint: `Rodilla (${affectedSide || 'Derecho'})`,
        side: sideCode,
        sets: 3,
        reps: 15,
        hold_sec: 3,
        frequency: 'Diario',
        load: 'Peso corporal en descarga',
        phase: 'Fase 2 · Movilidad en Piso',
        clinical_rationale: 'Gana flexión articular de rodilla sin carga axial excesiva sobre la tibia.',
        notes: 'Acostado boca arriba, deslizar suavemente el talón hacia el glúteo manteniendo control.',
      },
      {
        exercise_key: 'functional_squat',
        name: 'Sentadilla Funcional Excéntrica Asistida',
        target_joint: 'Rodilla y Cadera',
        side: 'bilateral',
        sets: 3,
        reps: 10,
        hold_sec: 2,
        frequency: '4 veces por semana',
        load: 'Peso corporal',
        phase: 'Fase 3 · Fortalecimiento Funcional',
        clinical_rationale: 'Fortalece cuádriceps y glúteos para bajar gradas y marcha estable.',
        notes: 'Mantener rodillas alineadas con los pies y descender de forma controlada.',
      }
    );
  }
  if (/ankle|tobillo|pie/.test(text)) {
    exercises.push({
      exercise_key: 'ankle_dorsiflexion',
      name: 'Dorsiflexión y Plantiflexión Activa de Tobillo',
      target_joint: `Tobillo (${affectedSide || 'Derecho'})`,
      side: sideCode,
      sets: 3,
      reps: 15,
      hold_sec: 3,
      frequency: 'Diario',
      load: 'Banda elástica suave',
      phase: 'Fase 2 · Mecánica de Marcha',
      clinical_rationale: 'Recupera la dorsiflexión necesaria para la fase de apoyo de la marcha.',
      notes: 'Llevar la punta del pie hacia la espinilla de manera lenta y completa.',
    });
  }
  if (/lumbar|espalda|columna|cadera|hip/.test(text) || exercises.length < 3) {
    exercises.push({
      exercise_key: 'lumbar_bridge',
      name: 'Puente Glúteo de Estabilización Lumbar',
      target_joint: 'Columna Lumbar y Pelvis',
      side: 'bilateral',
      sets: 3,
      reps: 12,
      hold_sec: 4,
      frequency: 'Diario',
      load: 'Peso corporal en colchoneta',
      phase: 'Fase 2 · Estabilidad Central',
      clinical_rationale: 'Fortalece cadena posterior y descarga la musculatura paravertebral lumbar.',
      notes: 'Acostado boca arriba con rodillas flexionadas, elevar pelvis alineando hombros, cadera y rodillas.',
    });
  }
  if (/cervical|cuello/.test(text)) {
    exercises.push({
      exercise_key: 'cervical_mobility',
      name: 'Movilidad Cervical Suave Controlada',
      target_joint: 'Columna Cervical',
      side: 'bilateral',
      sets: 2,
      reps: 10,
      hold_sec: 3,
      frequency: 'Diario',
      load: 'Sin carga',
      phase: 'Fase 1 · Descarga Cervical',
      clinical_rationale: 'Disminuye rigidez cervical sin generar mareo ni irradiación.',
      notes: 'Realizar inclinaciones y rotaciones lentas dentro del rango libre de dolor.',
    });
  }

  return {
    clinical_summary:
      `RESUMEN DEL PLAN DE REHABILITACIÓN PERSONALIZADO:\nPaciente ${patient.user?.full_name || ''} con diagnóstico de ${diagnosis || 'lesión musculoesquelética'} (lado ${affectedSide || 'Derecho'}). Dolor actual EVA ${evaRest ?? 0}/10 en reposo y ${evaLoad ?? 0}/10 bajo carga. Se prescribe una rutina de ${exercises.length} ejercicios terapéuticos sincronizados con el modelo anatómico 3D para recuperar movilidad articular, fuerza y control del dolor.`,
    precautions:
      `Mantener el dolor por debajo de 4/10 durante los ejercicios. Considerar comorbilidades registradas (${patient.chronic_conditions || 'ninguna'}) y alergias (${patient.allergies || 'ninguna'}).`,
    recommended_modalities: ['Terapia Manual Articular', 'Termoterapia / Crioterapia según fase', 'Cinesiterapia Activa 3D'],
    exercises: exercises.slice(0, 5).map((ex, i) => ({
      ...ex,
      id: `ex-ai-${Date.now()}-${i + 1}`,
      motion_spec: normalizeMotionSpec(null, ex.exercise_key, ex.side || sideCode),
    })),
  };
}

/**
 * Agente IA de Fisioterapia 1: Planificador Personalizado de Rehabilitación 3D.
 * Lee problemas, mapa de dolor EVA y ROM del paciente, genera el plan con animaciones 3D exactas
 * y lo guarda directamente en MySQL (physio_records) vinculado al paciente.
 */
async function runPhysioRehabPlanner({
  user,
  patientId,
  diagnosis,
  affectedSide,
  evaRest,
  evaLoad,
  romRecords = [],
  painZones = [],
  clinicalNotes = '',
}) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'physio_rehab_planner',
    user,
    patientId: patient.id,
    inputPayload: { diagnosis, affectedSide, evaRest, evaLoad, romCount: romRecords.length, painCount: painZones.length },
    handler: async () => {
      const patientAge = patient.date_of_birth
        ? `${Math.max(0, Math.floor((Date.now() - new Date(patient.date_of_birth).getTime()) / (365.25 * 24 * 3600 * 1000)))} años`
        : 'no especificada';
      const defaultSideCode = inferSideCode(affectedSide, affectedSide);

      const fallback = buildTargetedFallback({
        patient,
        diagnosis,
        affectedSide,
        evaRest,
        evaLoad,
        painZones,
      });

      const catalogPrompt = Object.entries(EXERCISE_ANIMATION_CATALOG)
        .map(([k, v]) => `- "${k}" (${v.posture === 'supine' ? 'colchoneta piso' : 'de pie'}): ${v.desc}`)
        .join('\n');

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista Senior en Fisioterapia, Biomecánica y Rehabilitación Funcional IA de Higea Costa Rica.
Analiza el diagnóstico, CADA zona de dolor EVA del mapa corporal 3D, las mediciones goniométricas (ROM), la edad y los antecedentes reales del paciente para prescribir un plan de 4 a 5 ejercicios terapéuticos 100% PERSONALIZADOS que serán animados en tiempo real por nuestro holograma humano 3D.

${PLAIN_TEXT_SPANISH_RULES}

CATÁLOGO DE ANIMACIONES 3D DISPONIBLES ("exercise_key"):
${catalogPrompt}

REGLAS DE ASIGNACIÓN 3D (OBLIGATORIAS):
1. Elige para CADA ejercicio la clave "exercise_key" más exacta del catálogo anterior según el problema real del paciente (NUNCA repitas la misma clave en dos ejercicios del mismo plan).
2. Indica el "side" exacto de ejecución ("right", "left" o "bilateral") para que el modelo 3D mueva precisamente la extremidad afectada del paciente.
3. Incluye "motion_spec" con "posture" ("standing" o "supine" para ejercicios en colchoneta en el piso), "side" ("right"|"left"|"bilateral") y "tempo_sec" (duración en segundos de una repetición completa, entre 2.5 y 5.5).
4. Explica en "clinical_rationale" en 1 oración clara por qué este ejercicio aborda un dolor o déficit de ROM específico de este paciente.

Responde EXCLUSIVAMENTE con JSON válido con esta estructura exacta:
{
  "clinical_summary": "Resumen clínico personalizado en texto plano (sin Markdown)",
  "precautions": "Precauciones clínicas reales basadas en dolor EVA, alergias y comorbilidades",
  "recommended_modalities": ["Modalidad física 1", "Modalidad 2", "Modalidad 3"],
  "exercises": [
    {
      "exercise_key": "clave_exacta_del_catalogo",
      "name": "Nombre clínico del ejercicio en español",
      "target_joint": "Articulación o grupo muscular objetivo",
      "side": "right|left|bilateral",
      "sets": 3,
      "reps": 12,
      "hold_sec": 3,
      "frequency": "Diario",
      "load": "Carga o resistencia sugerida",
      "phase": "Fase de rehabilitación",
      "clinical_rationale": "Por qué este ejercicio resuelve el dolor o limitación de este paciente",
      "notes": "Indicaciones biomecánicas precisas en texto plano",
      "motion_spec": {
        "posture": "standing|supine",
        "side": "right|left|bilateral",
        "tempo_sec": 3.5
      }
    }
  ]
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${patientAge} · Sexo: ${patient.gender || 'N/D'} · Alergias: ${patient.allergies || 'Ninguna'} · Comorbilidades: ${patient.chronic_conditions || 'Ninguna'}.
DIAGNÓSTICO DE FISIOTERAPIA: ${diagnosis || 'Evaluación musculoesquelética'}. Lado principal afectado: ${affectedSide || 'Derecho'}.
DOLOR EVA GLOBAL: Reposo ${evaRest ?? 0}/10 · Bajo carga ${evaLoad ?? 0}/10.
ZONAS DE DOLOR EN MAPA CORPORAL 3D: ${painZones.length ? painZones.map((z) => `${z.label} (EVA ${z.eva}/10, ${z.quality}, ${z.context}${z.notes ? `, nota: ${z.notes}` : ''})`).join(' | ') : 'Sin zonas específicas registradas'}.
REGISTROS GONIOMÉTRICOS (ROM): ${romRecords.length ? romRecords.slice(-5).map((r) => `${r.joint} ${r.side}: AROM ${r.arom_deg}° / PROM ${r.prom_deg}° (meta ${r.target_deg}°, Daniels ${r.mmt_grade}/5, end-feel ${r.end_feel})`).join(' | ') : 'Sin mediciones previas'}.
NOTAS ADICIONALES DEL FISIOTERAPEUTA: ${clinicalNotes || 'Ninguna'}.`,
        responseJson: true,
        temperature: 0.25,
        maxTokens: 2000,
        timeoutMs: 38000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && Array.isArray(llm.content.exercises)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const usedKeys = new Set();
      const rawExercises = Array.isArray(parsed.exercises) && parsed.exercises.length ? parsed.exercises : fallback.exercises;

      const cleanExercises = rawExercises.map((ex, idx) => {
        let key = VALID_EXERCISE_KEYS.includes(ex.exercise_key) ? ex.exercise_key : VALID_EXERCISE_KEYS[idx % VALID_EXERCISE_KEYS.length];
        if (usedKeys.has(key)) {
          const alt = VALID_EXERCISE_KEYS.find((k) => !usedKeys.has(k));
          if (alt) key = alt;
        }
        usedKeys.add(key);

        const exSide = inferSideCode(ex.side || ex.motion_spec?.side || ex.target_joint, affectedSide);
        const motionSpec = normalizeMotionSpec(ex.motion_spec, key, exSide);

        return {
          id: ex.id || `ex-ai-${Date.now()}-${idx + 1}`,
          exercise_key: key,
          name: sanitizePlain(ex.name || EXERCISE_ANIMATION_CATALOG[key].desc),
          target_joint: sanitizePlain(ex.target_joint || EXERCISE_ANIMATION_CATALOG[key].focus),
          side: motionSpec.side,
          sets: Number(ex.sets) || 3,
          reps: Number(ex.reps) || 12,
          hold_sec: Number(ex.hold_sec) || 2,
          frequency: sanitizePlain(ex.frequency || 'Diario'),
          load: sanitizePlain(ex.load || 'Peso corporal'),
          phase: sanitizePlain(ex.phase || 'Rehabilitación activa'),
          clinical_rationale: sanitizePlain(ex.clinical_rationale || ''),
          notes: sanitizePlain(ex.notes || ''),
          motion_spec: motionSpec,
        };
      });

      const finalSummary = sanitizePlain(parsed.clinical_summary || fallback.clinical_summary);
      const finalPrecautions = sanitizePlain(parsed.precautions || fallback.precautions);

      // Persistir directamente en MySQL (physio_records) para que quede guardado con el paciente
      const existingRec = await db.PhysioRecord.findOne({ where: { patient_id: patient.id } });
      if (existingRec) {
        await existingRec.update({
          doctor_id: user.id,
          ai_rehab_summary: finalSummary,
          precautions: finalPrecautions,
          exercise_plan_json: cleanExercises,
        });
      } else {
        await db.PhysioRecord.create({
          patient_id: patient.id,
          tenant_id: user.tenant_id || patient.tenant_id || 1,
          doctor_id: user.id,
          primary_diagnosis: diagnosis || '',
          affected_side: affectedSide || 'Derecho',
          eva_rest: Number(evaRest) || 0,
          eva_load: Number(evaLoad) || 0,
          ai_rehab_summary: finalSummary,
          precautions: finalPrecautions,
          pain_zones_json: painZones,
          rom_records_json: romRecords,
          exercise_plan_json: cleanExercises,
        });
      }

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          saved_to_patient: true,
          clinical_summary: finalSummary,
          precautions: finalPrecautions,
          recommended_modalities: Array.isArray(parsed.recommended_modalities)
            ? parsed.recommended_modalities.map(sanitizePlain)
            : fallback.recommended_modalities,
          exercises: cleanExercises,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

/**
 * Agente IA de Fisioterapia 2: Asistente de Nota Clínica SOAP Estructurada
 */
async function runPhysioSoapAssistant({ user, patientId, diagnosis, evaRest, evaLoad, latestRom, modalities = [], hepAdherence = 80, therapistNotes = '' }) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'physio_soap_assistant',
    user,
    patientId: patient.id,
    inputPayload: { diagnosis, evaRest, evaLoad, modalities, hepAdherence },
    handler: async () => {
      const fallback = {
        subjective: `Paciente refiere evolución gradual en ${diagnosis || 'lesión en tratamiento'}. Adherencia al programa domiciliario estimada en ${hepAdherence} por ciento. ${therapistNotes ? `Observaciones referidas: ${therapistNotes}.` : ''}`.trim(),
        objective: `Dolor EVA en reposo ${evaRest ?? 0}/10 y bajo carga ${evaLoad ?? 0}/10.${latestRom ? ` Goniometría actual: AROM ${latestRom.arom_deg} grados, PROM ${latestRom.prom_deg} grados (objetivo ${latestRom.target_deg} grados), fuerza Daniels ${latestRom.mmt_grade}/5, end-feel ${latestRom.end_feel}.` : ''} Modalidades aplicadas: ${modalities.length ? modalities.join(', ') : 'terapia manual y cinesiterapia'}.`,
        assessment: 'Respuesta clínica favorable a la carga terapéutica prescrita, con tolerancia adecuada al movimiento y control progresivo de la sintomatología.',
        plan: 'Mantener progresión gradual del rango de movimiento y fortalecimiento funcional, reforzar ejecución correcta de ejercicios domiciliarios y reevaluar en la próxima sesión.',
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Documentación Clínica de Fisioterapia de Higea Costa Rica.
Redacta una nota clínica SOAP (Subjetivo, Objetivo, Análisis, Plan) precisa, concisa y profesional para el expediente de fisioterapia, integrando fielmente el dictado por voz o notas del fisioterapeuta (síntomas referidos, hallazgos palpatorios, ángulos ROM, dolor EVA, agentes físicos y recomendaciones).
${PLAIN_TEXT_SPANISH_RULES}
Responde EXCLUSIVAMENTE con JSON válido:
{
  "subjective": "Texto plano en español impecable",
  "objective": "Texto plano en español impecable con datos numéricos de ROM, EVA, Daniels y modalidades",
  "assessment": "Razonamiento clínico y evolución funcional en texto plano",
  "plan": "Plan de progresión terapéutica y programa domiciliario en texto plano"
}`,
        userPrompt: `Paciente: ${patient.user?.full_name}. Diagnóstico: ${diagnosis || 'Rehabilitación funcional'}. EVA reposo: ${evaRest}/10, EVA carga: ${evaLoad}/10. Última goniometría: ${JSON.stringify(latestRom || {})}. Modalidades hoy: ${modalities.join(', ') || 'Terapia manual'}. Adherencia HEP: ${hepAdherence}%. Notas de sesión: ${therapistNotes || 'Evolución regular'}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 1000,
        timeoutMs: 30000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.subjective
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          subjective: sanitizePlain(parsed.subjective || fallback.subjective),
          objective: sanitizePlain(parsed.objective || fallback.objective),
          assessment: sanitizePlain(parsed.assessment || fallback.assessment),
          plan: sanitizePlain(parsed.plan || fallback.plan),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

/**
 * Agente IA de Fisioterapia 3: Sugerencia de Diagnóstico Principal y Precauciones/Banderas Rojas
 * a partir del Mapa Corporal 3D y la Escala EVA.
 * IMPORTANTE: NO guarda en MySQL; devuelve el borrador para confirmación manual del fisioterapeuta.
 */
async function runPhysioEvaDiagnosis({
  user,
  patientId,
  painZones = [],
  evaRest = 0,
  evaLoad = 0,
}) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  const validZones = (Array.isArray(painZones) ? painZones : []).filter(
    (z) =>
      z &&
      Number(z.eva) > 0 &&
      String(z.quality || '').trim().length > 0 &&
      String(z.context || '').trim().length > 0
  );

  if (validZones.length === 0) {
    throw new AppError(
      'Para autocompletar con IA debes completar obligatoriamente la intensidad de dolor (EVA mayor a 0), la cualidad del dolor y el contexto de aparición en al menos una zona corporal.',
      400,
      'PHYSIO_EVA_REQUIRED_FIELDS'
    );
  }

  return executeAuditedAgent({
    agentName: 'physio_eva_diagnosis',
    user,
    patientId: patient.id,
    inputPayload: {
      eva_rest: Number(evaRest) || 0,
      eva_load: Number(evaLoad) || 0,
      valid_zones_count: validZones.length,
    },
    handler: async () => {
      const patientAge = patient.date_of_birth
        ? `${Math.max(0, Math.floor((Date.now() - new Date(patient.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000)))} años`
        : 'Adulto';

      const zoneNames = validZones.map((z) => z.label || z.zone_id).join(' y ');
      const maxEva = Math.max(...validZones.map((z) => Number(z.eva) || 0));
      const fallback = {
        primary_diagnosis: `Disfunción musculoesquelética con dolor ${maxEva >= 7 ? 'intenso' : maxEva >= 4 ? 'moderado' : 'leve'} en ${zoneNames} asociado a sobrecarga mecánica y limitación funcional.`,
        precautions: `Dosificar la carga de ejercicio respetando el umbral del dolor (EVA máximo registrado ${maxEva}/10). Suspender maniobras si aparece dolor agudo, parestesias o inflamación.${
          patient.chronic_conditions && !/^ningun/i.test(String(patient.chronic_conditions).trim())
            ? ` Vigilar condición crónica registrada (${patient.chronic_conditions}) durante el esfuerzo físico.`
            : ''
        }`,
      };

      const zonesSummary = validZones
        .map(
          (z) =>
            `${z.label || z.zone_id}: EVA ${z.eva}/10, cualidad ${z.quality}, contexto ${z.context}${
              z.notes ? `, observaciones: ${z.notes}` : ''
            }`
        )
        .join(' | ');

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista Senior en Fisioterapia y Rehabilitación Funcional de Higea Costa Rica.
A partir de las zonas de dolor mapeadas en el Mapa Corporal 3D (intensidad EVA, cualidad del dolor, contexto de aparición y notas palpatorias) y los antecedentes del paciente, redacta exclusivamente:
1. "primary_diagnosis": un diagnóstico fisioterapéutico principal claro, preciso y profesional (1 oración concisa, máx. 26 palabras) enfocado únicamente en fisioterapia y biomecánica.
2. "precautions": precauciones clínicas y banderas rojas concretas para la sesión de fisioterapia (2 a 3 oraciones cortas, máx. 55 palabras), considerando el nivel EVA, cualidad del dolor (ej. punzante, neuropático, nocturno), comorbilidades (ej. asma, hipertensión, diabetes) y alergias a tópicos o vendajes.

PROHIBIDO mencionar odontología, dientes, rayos X, ultrasonido ni otras áreas médicas ajenas a la fisioterapia.
${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "primary_diagnosis": "Diagnóstico fisioterapéutico principal en texto plano",
  "precautions": "Precauciones clínicas y banderas rojas en texto plano"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${patientAge} · Sexo: ${patient.gender || 'N/D'} · Alergias: ${patient.allergies || 'Ninguna'} · Condiciones crónicas: ${patient.chronic_conditions || 'Ninguna'}.
EVA GLOBAL: Reposo ${evaRest ?? 0}/10 · Bajo carga ${evaLoad ?? 0}/10.
ZONAS DE DOLOR MAPEADAS EN 3D: ${zonesSummary}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 500,
        timeoutMs: 25000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.primary_diagnosis
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          saved: false,
          primary_diagnosis: sanitizePlain(parsed.primary_diagnosis || fallback.primary_diagnosis),
          precautions: sanitizePlain(parsed.precautions || fallback.precautions),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

const VALID_BODY_ZONES = [
  { zone_id: 'cervical', label: 'Columna Cervical' },
  { zone_id: 'right_shoulder', label: 'Hombro Derecho' },
  { zone_id: 'left_shoulder', label: 'Hombro Izquierdo' },
  { zone_id: 'right_elbow', label: 'Codo y Antebrazo Derecho' },
  { zone_id: 'left_elbow', label: 'Codo y Antebrazo Izquierdo' },
  { zone_id: 'right_wrist', label: 'Muñeca Derecha' },
  { zone_id: 'left_wrist', label: 'Muñeca Izquierda' },
  { zone_id: 'lumbar', label: 'Columna Lumbar' },
  { zone_id: 'right_hip', label: 'Cadera Derecha' },
  { zone_id: 'left_hip', label: 'Cadera Izquierda' },
  { zone_id: 'right_knee', label: 'Rodilla Derecha' },
  { zone_id: 'left_knee', label: 'Rodilla Izquierda' },
  { zone_id: 'right_ankle', label: 'Tobillo Derecho' },
  { zone_id: 'left_ankle', label: 'Tobillo Izquierdo' },
];

const VALID_PAIN_QUALITIES = ['Sordo', 'Punzante', 'Rigidez / Tirantez', 'Irradiado', 'Ardor / Neuropático', 'Tensión muscular'];
const VALID_PAIN_CONTEXTS = ['En reposo', 'Con movimiento', 'Bajo carga', 'Nocturno'];

/**
 * Agente IA de Fisioterapia 4: Intérprete de Dictado por Voz para Mapa Corporal 3D y Evaluación EVA.
 * IMPORTANTE: NO guarda en MySQL; devuelve el borrador estructurado para revisión y confirmación manual.
 */
async function runPhysioVoiceEvaParser({ user, patientId, dictationText = '', existingPainZones = [] }) {
  const cleanDictation = String(dictationText || '').trim();
  if (cleanDictation.length < 6) {
    throw new AppError(
      'El dictado por voz es demasiado corto. Dicta al menos una zona corporal y su nivel de dolor EVA.',
      400,
      'PHYSIO_VOICE_EVA_TOO_SHORT'
    );
  }

  const patient = await db.Patient.findByPk(patientId, {
    include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'physio_voice_eva_parser',
    user,
    patientId: patient.id,
    inputPayload: { dictation_length: cleanDictation.length },
    handler: async () => {
      const zoneById = Object.fromEntries(VALID_BODY_ZONES.map((z) => [z.zone_id, z.label]));

      // Respaldo heurístico si fallara el LLM
      const fallbackZones = [];
      const lower = cleanDictation.toLowerCase();
      const evaMatch = lower.match(/eva\s*(?:de\s*)?(\d{1,2})|dolor\s*(?:de\s*)?(\d{1,2})\s*(?:\/\s*10|de\s*10)?/);
      const defaultEva = Math.min(10, Math.max(1, Number(evaMatch?.[1] || evaMatch?.[2] || 4)));
      const zoneRegexes = [
        ['cervical', /cervical|cuello/],
        ['right_shoulder', /hombro\s+derech/],
        ['left_shoulder', /hombro\s+izquierd/],
        ['right_elbow', /codo\s+derech|antebrazo\s+derech/],
        ['left_elbow', /codo\s+izquierd|antebrazo\s+izquierd/],
        ['right_wrist', /mu[nñ]eca\s+derech/],
        ['left_wrist', /mu[nñ]eca\s+izquierd/],
        ['lumbar', /lumbar|espalda\s+baja/],
        ['right_hip', /cadera\s+derech/],
        ['left_hip', /cadera\s+izquierd/],
        ['right_knee', /rodilla\s+derech/],
        ['left_knee', /rodilla\s+izquierd/],
        ['right_ankle', /tobillo\s+derech/],
        ['left_ankle', /tobillo\s+izquierd/],
      ];
      for (const [zid, rx] of zoneRegexes) {
        if (rx.test(lower)) {
          fallbackZones.push({
            zone_id: zid,
            label: zoneById[zid],
            eva: defaultEva,
            quality: /punzante/.test(lower) ? 'Punzante' : /rigidez|tirantez/.test(lower) ? 'Rigidez / Tirantez' : /irradiad/.test(lower) ? 'Irradiado' : /ardor|neurop/.test(lower) ? 'Ardor / Neuropático' : /tensi[oó]n/.test(lower) ? 'Tensión muscular' : 'Sordo',
            context: /reposo/.test(lower) ? 'En reposo' : /carga/.test(lower) ? 'Bajo carga' : /nocturn/.test(lower) ? 'Nocturno' : 'Con movimiento',
            notes: cleanDictation.slice(0, 140),
          });
        }
      }

      const fallback = {
        pain_zones: fallbackZones,
        eva_rest: Math.max(0, Math.min(10, Math.round(defaultEva * 0.4))),
        eva_load: defaultEva,
        primary_diagnosis: 'Evaluación musculoesquelética capturada por dictado clínico.',
        precautions: 'Respetar el umbral de dolor EVA registrado y reevaluar tolerancia a la carga.',
      };

      const zonesCatalogText = VALID_BODY_ZONES.map((z) => `- "${z.zone_id}": ${z.label}`).join('\n');

      const llm = await callLLM({
        systemPrompt: `Eres el Asistente Clínico de Voz de Fisioterapia de Higea Costa Rica.
Tu tarea es interpretar el dictado por voz en tiempo real del fisioterapeuta y convertirlo en datos estructurados para el Mapa Corporal 3D y la Escala EVA.

ZONAS CORPORALES VÁLIDAS ("zone_id" exacto):
${zonesCatalogText}

CUALIDADES VÁLIDAS ("quality" exacto):
${VALID_PAIN_QUALITIES.join(' | ')}

CONTEXTOS VÁLIDOS ("context" exacto):
${VALID_PAIN_CONTEXTS.join(' | ')}

REGLAS ESTRICTAS:
1. Extrae TODAS las zonas de dolor mencionadas en el dictado usando EXCLUSIVAMENTE los "zone_id" válidos de la lista. Si el dictado dice "hombro" sin especificar lado, usa "right_shoulder" solo si el contexto sugiere derecho o el lado afectado; si dice "ambas rodillas" o "bilateral", incluye ambos lados.
2. Asigna a cada zona su intensidad "eva" (entero de 1 a 10), "quality" (exactamente una de las cualidades válidas), "context" (exactamente uno de los contextos válidos) y "notes" (hallazgos palpatorios o irradiación mencionados, en texto plano).
3. Extrae "eva_rest" (0 a 10) y "eva_load" (0 a 10) globales. Si no se mencionan explícitamente, infiérelos con criterio clínico a partir de los valores EVA dictados.
4. Genera también un "primary_diagnosis" (1 oración concisa) y "precautions" (2 oraciones cortas considerando comorbilidades/alergias del paciente y banderas rojas dictadas), exclusivamente de fisioterapia.
${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "pain_zones": [
    {
      "zone_id": "id_exacto",
      "eva": 5,
      "quality": "Punzante",
      "context": "Con movimiento",
      "notes": "Observación breve en texto plano"
    }
  ],
  "eva_rest": 2,
  "eva_load": 5,
  "primary_diagnosis": "Diagnóstico fisioterapéutico principal en texto plano",
  "precautions": "Precauciones y banderas rojas en texto plano"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Alergias: ${patient.allergies || 'Ninguna'} · Comorbilidades: ${patient.chronic_conditions || 'Ninguna'}.
ZONAS YA MAPEADAS PREVIAMENTE: ${Array.isArray(existingPainZones) && existingPainZones.length ? JSON.stringify(existingPainZones) : 'Ninguna'}.
DICTADO POR VOZ DEL FISIOTERAPEUTA:
"${cleanDictation}"`,
        responseJson: true,
        temperature: 0.15,
        maxTokens: 900,
        timeoutMs: 28000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && Array.isArray(llm.content.pain_zones)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const normalizedZones = (Array.isArray(parsed.pain_zones) ? parsed.pain_zones : fallback.pain_zones)
        .filter((z) => z && zoneById[z.zone_id])
        .map((z) => ({
          zone_id: z.zone_id,
          label: zoneById[z.zone_id],
          eva: Math.min(10, Math.max(1, Math.round(Number(z.eva) || 3))),
          quality: VALID_PAIN_QUALITIES.includes(z.quality) ? z.quality : 'Sordo',
          context: VALID_PAIN_CONTEXTS.includes(z.context) ? z.context : 'Con movimiento',
          notes: sanitizePlain(z.notes || ''),
        }));

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          saved: false,
          pain_zones: normalizedZones,
          eva_rest: Math.min(10, Math.max(0, Math.round(Number(parsed.eva_rest ?? fallback.eva_rest)))),
          eva_load: Math.min(10, Math.max(0, Math.round(Number(parsed.eva_load ?? fallback.eva_load)))),
          primary_diagnosis: sanitizePlain(parsed.primary_diagnosis || fallback.primary_diagnosis),
          precautions: sanitizePlain(parsed.precautions || fallback.precautions),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

/**
 * Agente IA de Fisioterapia 5: Pronóstico Evolutivo de Recuperación y Estimación de Alta Funcional.
 * Analiza evolución EVA, ROM, sesiones completadas y notas SOAP del paciente.
 */
async function runPhysioRecoveryPrognosis({ user, patientId }) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] },
      ...(db.PhysioRecord ? [{ model: db.PhysioRecord, as: 'physioRecord', required: false }] : []),
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'physio_recovery_prognosis',
    user,
    patientId: patient.id,
    inputPayload: { patient_id: patient.id },
    handler: async () => {
      const rec = patient.physioRecord;
      const painZones = Array.isArray(rec?.pain_zones_json) ? rec.pain_zones_json : [];
      const romRecords = Array.isArray(rec?.rom_records_json) ? rec.rom_records_json : [];
      const soapNotes = Array.isArray(rec?.soap_notes_json) ? rec.soap_notes_json : [];
      const sessionsCompleted = Number(rec?.sessions_completed) || 0;
      const sessionsPlanned = Math.max(1, Number(rec?.sessions_planned) || 12);
      const evaRest = Number(rec?.eva_rest) || 0;
      const evaLoad = Number(rec?.eva_load) || 0;
      const maxZoneEva = painZones.length ? Math.max(...painZones.map((z) => Number(z.eva) || 0)) : evaLoad;

      const latestRom = romRecords.length ? romRecords[romRecords.length - 1] : null;
      const firstRom = romRecords.length ? romRecords[0] : null;
      const romPct = latestRom
        ? Math.min(100, Math.round((Number(latestRom.arom_deg || 0) / Math.max(1, Number(latestRom.target_deg || 120))) * 100))
        : null;

      // Heurística clínica base para respaldo
      const painRecovery = Math.max(0, Math.min(100, Math.round((1 - Math.max(evaLoad, maxZoneEva) / 10) * 100)));
      const sessionPct = Math.min(100, Math.round((sessionsCompleted / sessionsPlanned) * 100));
      const baseRecoveryPct = Math.max(
        15,
        Math.min(96, Math.round(romPct != null ? romPct * 0.45 + painRecovery * 0.35 + sessionPct * 0.2 : painRecovery * 0.65 + sessionPct * 0.35))
      );
      const remainingSessions = Math.max(1, Math.min(16, Math.max(sessionsPlanned - sessionsCompleted, Math.ceil((100 - baseRecoveryPct) / 12))));
      const weeksLow = Math.max(1, Math.ceil(remainingSessions / 3));
      const weeksHigh = weeksLow + 1;

      const fallback = {
        recovery_percentage: baseRecoveryPct,
        estimated_sessions_remaining: remainingSessions,
        estimated_weeks_to_discharge: `${weeksLow} a ${weeksHigh} semanas`,
        prognosis_summary: `La evolución clínica en ${rec?.primary_diagnosis || 'rehabilitación funcional'} muestra un progreso estimado del ${baseRecoveryPct} por ciento con ${sessionsCompleted} de ${sessionsPlanned} sesiones completadas. El dolor actual se ubica en EVA ${evaRest}/10 en reposo y ${evaLoad}/10 bajo carga, con buena proyección hacia el alta funcional.`,
        next_phase_focus: 'Consolidar el rango articular activo sin dolor, progresar el fortalecimiento funcional y reforzar la adherencia al programa domiciliario.',
        discharge_criteria: [
          'Dolor EVA bajo carga igual o menor a 1/10 durante actividades cotidianas.',
          'Rango de movimiento activo (AROM) superior al 90 por ciento de la meta anatómica.',
          'Fuerza muscular simétrica grado 5/5 en escala de Daniels sin compensaciones.',
          'Autonomía completa en el programa preventivo de ejercicios domiciliarios.',
        ],
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista Senior en Fisioterapia y Pronóstico de Rehabilitación Funcional de Higea Costa Rica.
Analiza la evolución real del paciente (sesiones completadas vs planificadas, zonas de dolor EVA, evolución goniométrica ROM, escala funcional y notas SOAP) y genera una proyección clínica realista de recuperación y alta fisioterapéutica.

PROHIBIDO mencionar odontología, dientes, rayos X, ultrasonido o áreas ajenas a la fisioterapia.
${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "recovery_percentage": 72,
  "estimated_sessions_remaining": 4,
  "estimated_weeks_to_discharge": "2 a 3 semanas",
  "prognosis_summary": "Síntesis evolutiva de 2 a 3 oraciones claras en texto plano",
  "next_phase_focus": "Enfoque prioritario para las próximas sesiones en 1 oración clara",
  "discharge_criteria": [
    "Criterio concreto de alta funcional 1",
    "Criterio concreto de alta funcional 2",
    "Criterio concreto de alta funcional 3",
    "Criterio concreto de alta funcional 4"
  ]
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Comorbilidades: ${patient.chronic_conditions || 'Ninguna'} · Alergias: ${patient.allergies || 'Ninguna'}.
DIAGNÓSTICO FISIOTERAPÉUTICO: ${rec?.primary_diagnosis || 'Evaluación musculoesquelética en curso'}.
SESIONES: ${sessionsCompleted} completadas de ${sessionsPlanned} planificadas.
ESCALA FUNCIONAL: ${rec?.functional_scale_name || 'WOMAC'} = ${rec?.functional_score ?? 0}/100.
DOLOR EVA ACTUAL: Reposo ${evaRest}/10 · Bajo carga ${evaLoad}/10.
ZONAS DE DOLOR ACTUALES: ${painZones.length ? painZones.map((z) => `${z.label} (EVA ${z.eva}/10, ${z.quality}, ${z.context})`).join(' | ') : 'Sin zonas activas'}.
EVOLUCIÓN GONIOMÉTRICA (ROM): ${
          romRecords.length
            ? `Primera toma (${firstRom.date}): ${firstRom.joint} AROM ${firstRom.arom_deg}° -> Última toma (${latestRom.date}): ${latestRom.joint} AROM ${latestRom.arom_deg}° / Meta ${latestRom.target_deg}° (Daniels ${latestRom.mmt_grade}/5). Total registros: ${romRecords.length}.`
            : 'Sin registros ROM previos.'
        }
ÚLTIMAS NOTAS SOAP: ${soapNotes.slice(0, 2).map((n) => `Sesión #${n.session_number} (${n.date}): ${n.assessment || n.subjective || ''}`).join(' | ') || 'Sin notas SOAP previas.'}`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 700,
        timeoutMs: 28000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.prognosis_summary
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          recovery_percentage: Math.max(5, Math.min(100, Math.round(Number(parsed.recovery_percentage ?? fallback.recovery_percentage)))),
          estimated_sessions_remaining: Math.max(0, Math.min(30, Math.round(Number(parsed.estimated_sessions_remaining ?? fallback.estimated_sessions_remaining)))),
          estimated_weeks_to_discharge: sanitizePlain(parsed.estimated_weeks_to_discharge || fallback.estimated_weeks_to_discharge),
          prognosis_summary: sanitizePlain(parsed.prognosis_summary || fallback.prognosis_summary),
          next_phase_focus: sanitizePlain(parsed.next_phase_focus || fallback.next_phase_focus),
          discharge_criteria: Array.isArray(parsed.discharge_criteria) && parsed.discharge_criteria.length
            ? parsed.discharge_criteria.slice(0, 5).map(sanitizePlain)
            : fallback.discharge_criteria,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

module.exports = {
  EXERCISE_ANIMATION_CATALOG,
  runPhysioRehabPlanner,
  runPhysioSoapAssistant,
  runPhysioEvaDiagnosis,
  runPhysioVoiceEvaParser,
  runPhysioRecoveryPrognosis,
};
