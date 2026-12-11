'use strict';

const db = require('../../models');
const { executeAuditedAgent } = require('./baseAgent');
const { callLLM, parseJsonFromLLM } = require('./llm.client');

function normalizeText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function buildMealFallback({ description, nutrition, allergies }) {
  const desc = normalizeText(description);
  let kcal = 480;
  let protein = 30;
  let carbs = 48;
  let fat = 16;
  let fiber = 7;

  if (/ensalada|pollo|pescado|salmon|atun|pechuga|verdura|vegetal/.test(desc)) {
    kcal = 430;
    protein = 38;
    carbs = 32;
    fat = 14;
    fiber = 8;
  } else if (/pizza|hamburguesa|frito|papas|refresco|gaseosa|postre|pastel|helado/.test(desc)) {
    kcal = 790;
    protein = 24;
    carbs = 86;
    fat = 36;
    fiber = 3;
  } else if (/arroz|frijol|gallo\s*pinto|casado|huevo|aguacate|avena/.test(desc)) {
    kcal = 520;
    protein = 28;
    carbs = 58;
    fat = 17;
    fiber = 9;
  }

  const targetPerMeal = nutrition?.kcal_target ? Math.round(Number(nutrition.kcal_target) / 3.5) : 550;
  const diffRatio = Math.abs(kcal - targetPerMeal) / Math.max(200, targetPerMeal);
  const alignment = Math.max(45, Math.min(96, Math.round(94 - diffRatio * 55)));

  const allergyAlert =
    allergies && /mani|nuez|marisco|leche|lactosa|gluten|trigo|huevo|soya/i.test(allergies) && desc
      ? `Revisa que no contenga trazas de tus alergias registradas (${allergies}).`
      : 'No se detectan conflictos evidentes con tus alergias registradas.';

  return {
    mode: 'meal',
    meal_name: description?.trim() || 'Plato fotografiado',
    estimated_kcal: kcal,
    macros: { protein_g: protein, carbs_g: carbs, fat_g: fat, fiber_g: fiber },
    plan_alignment_score: alignment,
    alignment_verdict:
      alignment >= 80
        ? 'Muy bien alineado con tu plan nutricional'
        : alignment >= 65
          ? 'Alineación moderada con tu meta diaria'
          : 'Por encima o desequilibrado respecto a tu meta nutricional',
    positive_points: [
      `Aporte estimado cercano a ${kcal} kcal frente a ~${targetPerMeal} kcal sugeridas por tiempo de comida.`,
      'Buena oportunidad para complementar con agua según tu meta diaria de hidratación.',
    ],
    suggestions: [
      'Asegura que al menos la mitad del plato incluya vegetales frescos o fibra.',
      'Mantén una porción de proteína magra acorde a los gramos definidos por tu nutricionista.',
    ],
    allergy_check: allergyAlert,
  };
}

function buildMedicationFallback({ description, allergies, activeMeds, chronicConditions }) {
  const query = normalizeText(description);
  const allergyNorm = normalizeText(allergies);
  const medNames = activeMeds.map((m) => m.name).filter(Boolean);

  let riskLevel = 'safe';
  let allergyConflict = 'Sin conflicto directo detectado con tus alergias registradas.';
  const interactions = [];

  if (
    allergyNorm &&
    ((/penicilina|amoxicilina|ampicilina/.test(query) && /penicilina|amoxicilina/.test(allergyNorm)) ||
      (/ibuprofeno|naproxeno|aspirina|aine|diclofenaco/.test(query) && /aine|ibuprofeno|aspirina/.test(allergyNorm)) ||
      (/sulfa/.test(query) && /sulfa/.test(allergyNorm)))
  ) {
    riskLevel = 'danger';
    allergyConflict = `ALERTA CRITICA: Posible reacción alérgica cruzada con tus alergias registradas (${allergies}). NO lo consumas sin autorización médica.`;
  }

  if (/ibuprofeno|naproxeno|diclofenaco|ketorolaco|aspirina/.test(query)) {
    const hasCardioOrRenal = /hipertension|renal|diabetes|gastritis|ulcera/i.test(chronicConditions || '');
    const hasAnticoagOrMetformin = medNames.some((n) => /warfarina|losartan|enalapril|metformina|aspirina/i.test(n));
    if (hasCardioOrRenal || hasAnticoagOrMetformin) {
      if (riskLevel !== 'danger') riskLevel = 'caution';
      interactions.push(
        'Los antiinflamatorios (AINEs) pueden elevar la presión arterial o sobrecargar la función renal si tienes condiciones crónicas o antihipertensivos activos.'
      );
    }
  }

  const alreadyTaking = medNames.find((n) => query && query.includes(normalizeText(n).split(' ')[0]));
  if (alreadyTaking) {
    if (riskLevel === 'safe') riskLevel = 'caution';
    interactions.push(`Ya tienes registrado "${alreadyTaking}" en tu plan activo. Evita duplicar dosis.`);
  }

  if (!interactions.length && riskLevel === 'safe') {
    interactions.push('No se detectan interacciones mayores evidentes con tus recetas actuales.');
  }

  return {
    mode: 'medication',
    detected_medication: description?.trim() || 'Medicamento escaneado',
    risk_level: riskLevel,
    allergy_conflict: allergyConflict,
    interaction_findings: interactions,
    recommendation:
      riskLevel === 'danger'
        ? 'No tomes este medicamento y consulta inmediatamente con tu médico tratante.'
        : riskLevel === 'caution'
          ? 'Úsalo solo bajo confirmación de tu médico o farmacéutico revisando tu dosis actual.'
          : 'No se observan choques directos con tus alergias ni recetas activas; respeta siempre la dosis indicada.',
    should_consult_doctor: riskLevel !== 'safe',
  };
}

/**
 * Escáner IA con cámara para el Portal del Paciente:
 * - mode: 'meal' -> estima calorías, macros y alineación con el plan nutricional del paciente.
 * - mode: 'medication' -> valida seguridad frente a alergias, condiciones crónicas y recetas activas.
 */
async function runPatientCameraScanner({
  user,
  mode = 'meal',
  imageDataUrl = null,
  description = '',
  visualContext = null,
}) {
  const patient = await db.Patient.findOne({ where: { user_id: user.id } });
  if (!patient) {
    throw new Error('No se encontró el expediente del paciente.');
  }

  const visualLabels = Array.isArray(visualContext?.labels) ? visualContext.labels.slice(0, 8) : [];
  const colorProfile = visualContext?.color_profile || null;
  const fileHint = String(visualContext?.file_hint || '').trim();
  const combinedHint = [description, fileHint, ...visualLabels.map((l) => l.name || l)].filter(Boolean).join(', ');

  return executeAuditedAgent({
    agentName: 'patient-camera-scanner',
    user,
    patientId: patient.id,
    inputPayload: {
      mode,
      has_image: Boolean(imageDataUrl),
      description: String(description || '').slice(0, 200),
      visual_labels: visualLabels.slice(0, 5),
    },
    handler: async () => {

      const [nutrition, medications, generalRec] = await Promise.all([
        db.NutritionRecord ? db.NutritionRecord.findOne({ where: { patient_id: patient.id } }) : null,
        db.Medication.findAll({
          where: { patient_id: patient.id, status: 'active' },
          attributes: ['id', 'name', 'dosage', 'instructions'],
        }),
        db.GeneralMedicineRecord ? db.GeneralMedicineRecord.findOne({ where: { patient_id: patient.id } }) : null,
      ]);

      const activeMeds = [
        ...medications.map((m) => ({ name: m.name, dosage: m.dosage })),
        ...(Array.isArray(generalRec?.prescriptions_json)
          ? generalRec.prescriptions_json.map((rx) => ({
              name: rx.medication_name || rx.name,
              dosage: rx.dosage || '',
            }))
          : []),
      ].filter((m) => m.name);

      const safeMode = mode === 'medication' ? 'medication' : 'meal';
      const images = imageDataUrl ? [{ view_type: safeMode, data_url: imageDataUrl }] : [];

      if (safeMode === 'meal') {
        const systemPrompt =
          'Eres un nutricionista clínico experto de Higea con visión por computadora integrada. Recibes las etiquetas visuales detectadas en tiempo real de la foto del plato (MediaPipe Vision), su perfil cromático de alimentos (vegetales verdes, proteína dorada/a la plancha, carbohidratos claros, salsas/tomate) y cualquier nota del paciente. SIEMPRE identifica un nombre concreto y realista del plato en español basándote en las señales visuales (NUNCA respondas "Plato no identificable" ni te quejes de falta de descripción). Compara el plato con el plan nutricional real del paciente. Responde SOLO en JSON válido en español, sin emojis.';

        const userPrompt = JSON.stringify({
          tarea: 'Identifica el plato con base en la detección visual por computadora y estima calorías, macronutrientes y alineación con el plan nutricional real del paciente.',
          descripcion_paciente: description || null,
          deteccion_visual_computadora: {
            etiquetas_detectadas: visualLabels,
            perfil_cromatico_plato: colorProfile,
            pista_archivo: fileHint || null,
          },
          alergias_paciente: patient.allergies || 'Ninguna',
          condiciones_cronicas: patient.chronic_conditions || 'Ninguna',
          plan_nutricional: nutrition
            ? {
                meta_calorica_diaria: nutrition.kcal_target,
                proteina_g: nutrition.protein_g,
                carbohidratos_g: nutrition.carbs_g,
                grasas_g: nutrition.fat_g,
                fibra_g: nutrition.fiber_g,
                objetivo: nutrition.primary_goal,
                patron: nutrition.dietary_pattern,
              }
            : null,
          formato_json_requerido: {
            mode: 'meal',
            meal_name: 'Nombre concreto y claro del plato identificado (ej: Pechuga a la plancha con vegetales asados y ensalada)',
            estimated_kcal: 460,
            macros: { protein_g: 36, carbs_g: 28, fat_g: 15, fiber_g: 8 },
            plan_alignment_score: 88,
            alignment_verdict: 'Frase breve y precisa sobre alineación con su plan',
            positive_points: ['Punto positivo 1', 'Punto positivo 2'],
            suggestions: ['Sugerencia práctica 1', 'Sugerencia práctica 2'],
            allergy_check: 'Validación breve contra sus alergias registradas',
          },
        });

        const fallback = buildMealFallback({ description: combinedHint, nutrition, allergies: patient.allergies });
        const llmRes = await callLLM({
          systemPrompt,
          userPrompt,
          images,
          responseJson: true,
          temperature: 0.2,
          timeoutMs: 18000,
          fallbackBuilder: () => fallback,
        });

        const parsed = parseJsonFromLLM(llmRes.content) || fallback;
        return {
          provider: llmRes.provider,
          model: llmRes.model,
          output: {
            mode: 'meal',
            meal_name: parsed.meal_name || fallback.meal_name,
            estimated_kcal: Number(parsed.estimated_kcal) || fallback.estimated_kcal,
            macros: {
              protein_g: Number(parsed.macros?.protein_g) || fallback.macros.protein_g,
              carbs_g: Number(parsed.macros?.carbs_g) || fallback.macros.carbs_g,
              fat_g: Number(parsed.macros?.fat_g) || fallback.macros.fat_g,
              fiber_g: Number(parsed.macros?.fiber_g) || fallback.macros.fiber_g,
            },
            plan_alignment_score: Math.max(0, Math.min(100, Number(parsed.plan_alignment_score) || fallback.plan_alignment_score)),
            alignment_verdict: parsed.alignment_verdict || fallback.alignment_verdict,
            positive_points: Array.isArray(parsed.positive_points) && parsed.positive_points.length ? parsed.positive_points : fallback.positive_points,
            suggestions: Array.isArray(parsed.suggestions) && parsed.suggestions.length ? parsed.suggestions : fallback.suggestions,
            allergy_check: parsed.allergy_check || fallback.allergy_check,
          },
        };
      }

      // Modo medicamento
      const systemPrompt =
        'Eres un médico farmacéutico clínico de Higea. Evalúas un medicamento fotografiado (con señales visuales) o nombrado por el paciente frente a sus alergias reales, condiciones crónicas y medicamentos activos. Responde SOLO en JSON válido en español, sin emojis.';

      const userPrompt = JSON.stringify({
        tarea: 'Analiza el medicamento indicado o fotografiado y verifica posibles alergias cruzadas o interacciones con el perfil real del paciente.',
        medicamento_o_etiqueta: description || fileHint || 'Caja de medicamento fotografiada por el paciente.',
        deteccion_visual_computadora: {
          etiquetas_detectadas: visualLabels,
          pista_archivo: fileHint || null,
        },
        alergias_registradas: patient.allergies || 'Ninguna',
        condiciones_cronicas: patient.chronic_conditions || 'Ninguna',
        medicamentos_activos: activeMeds,
        formato_json_requerido: {
          mode: 'medication',
          detected_medication: 'Nombre del medicamento identificado',
          risk_level: 'safe | caution | danger',
          allergy_conflict: 'Evaluación clara frente a sus alergias registradas',
          interaction_findings: ['Hallazgo de interacción o seguridad 1'],
          recommendation: 'Recomendación práctica clara y segura',
          should_consult_doctor: false,
        },
      });

      const fallback = buildMedicationFallback({
        description: combinedHint,
        allergies: patient.allergies,
        activeMeds,
        chronicConditions: patient.chronic_conditions,
      });

      const llmRes = await callLLM({
        systemPrompt,
        userPrompt,
        images,
        responseJson: true,
        temperature: 0.15,
        timeoutMs: 18000,
        fallbackBuilder: () => fallback,
      });

      const parsed = parseJsonFromLLM(llmRes.content) || fallback;
      const validRisk = ['safe', 'caution', 'danger'].includes(parsed.risk_level)
        ? parsed.risk_level
        : fallback.risk_level;

      return {
        provider: llmRes.provider,
        model: llmRes.model,
        output: {
          mode: 'medication',
          detected_medication: parsed.detected_medication || fallback.detected_medication,
          risk_level: validRisk,
          allergy_conflict: parsed.allergy_conflict || fallback.allergy_conflict,
          interaction_findings:
            Array.isArray(parsed.interaction_findings) && parsed.interaction_findings.length
              ? parsed.interaction_findings
              : fallback.interaction_findings,
          recommendation: parsed.recommendation || fallback.recommendation,
          should_consult_doctor: Boolean(parsed.should_consult_doctor ?? validRisk !== 'safe'),
        },
      };
    },
  });
}

module.exports = { runPatientCameraScanner };
