'use strict';

const db = require('../../models');
const { AppError } = require('../../middlewares/error.middleware');
const { executeAuditedAgent } = require('./baseAgent');
const { callLLM, parseJsonFromLLM } = require('./llm.client');

const PLAIN_TEXT_SPANISH_RULES = `REGLAS OBLIGATORIAS DE FORMATO Y ORTOGRAFÍA:
- Redacta exclusivamente en texto plano en español clínico impecable de Costa Rica, respetando tildes y normas de la RAE.
- PROHIBIDO usar formato Markdown (sin asteriscos **, sin almohadillas #, sin guiones bajos _, sin tablas |---| ni viñetas con guiones).
- PROHIBIDO mencionar odontología, dientes, sillón dental, rayos X, ultrasonido, goniometría o fisioterapia ajena a la nutrición clínica.`;

function sanitizePlain(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/`+/g, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

function calcAge(dob) {
  if (!dob) return 35;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return 35;
  return Math.max(12, Math.min(95, Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 60 * 60 * 1000))));
}

function normalizePlateSplit(raw) {
  const v = Math.max(0, Number(raw?.vegetables ?? 40));
  const p = Math.max(0, Number(raw?.protein ?? 25));
  const c = Math.max(0, Number(raw?.carbs ?? 25));
  const f = Math.max(0, Number(raw?.fats ?? 10));
  const sum = v + p + c + f;
  if (sum <= 0) return { vegetables: 40, protein: 25, carbs: 25, fats: 10 };
  return {
    vegetables: Math.round((v / sum) * 100),
    protein: Math.round((p / sum) * 100),
    carbs: Math.round((c / sum) * 100),
    fats: Math.max(0, 100 - Math.round((v / sum) * 100) - Math.round((p / sum) * 100) - Math.round((c / sum) * 100)),
  };
}

/**
 * Agente IA de Nutrición 1: Generador de Plan Alimentario Clínico de 5 Tiempos + Plato 3D
 * Guarda automáticamente el plan en `nutrition_records` para el paciente.
 */
async function runNutritionMealPlanner({
  user,
  patientId,
  primaryGoal = '',
  dietaryPattern = 'Mediterránea balanceada',
  kcalTarget = 1900,
  proteinG = 120,
  carbsG = 195,
  fatG = 65,
  fiberG = 30,
  waterMlTarget = 2400,
  allergiesIntolerances = '',
  clinicalNotes = '',
}) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ...(db.NutritionRecord ? [{ model: db.NutritionRecord, as: 'nutritionRecord', required: false }] : []),
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'nutrition_meal_planner',
    user,
    patientId: patient.id,
    inputPayload: { primaryGoal, dietaryPattern, kcalTarget, proteinG, carbsG, fatG },
    handler: async () => {
      const rec = patient.nutritionRecord;
      const age = calcAge(patient.date_of_birth);
      const meds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Sin medicación activa';
      const labs = rec?.biochemical_markers_json || {};

      const fallbackMeals = [
        {
          id: `meal-ai-${Date.now()}-1`,
          slot: 'Desayuno',
          time: '07:00',
          title: 'Gallo pinto equilibrado con huevos revueltos y aguacate',
          foods: '1/2 taza de gallo pinto con frijoles negros, 2 huevos revueltos con espinaca y tomate, 1/4 de aguacate y café negro sin azúcar',
          kcal: Math.round(kcalTarget * 0.24),
          protein_g: Math.round(proteinG * 0.22),
          carbs_g: Math.round(carbsG * 0.24),
          fat_g: Math.round(fatG * 0.26),
          fiber_g: Math.round(fiberG * 0.25),
          glycemic_load: 'Baja',
          plate_split: { vegetables: 30, protein: 30, carbs: 25, fats: 15 },
          clinical_note: 'Aporta saciedad sostenida y estabilidad glucémica desde la primera comida.',
        },
        {
          id: `meal-ai-${Date.now()}-2`,
          slot: 'Merienda AM',
          time: '10:00',
          title: 'Yogur griego natural con chía y frutos rojos',
          foods: '150 g de yogur griego sin azúcar, 1 cda de chía hidratada y 1/2 taza de fresas frescas',
          kcal: Math.round(kcalTarget * 0.12),
          protein_g: Math.round(proteinG * 0.14),
          carbs_g: Math.round(carbsG * 0.11),
          fat_g: Math.round(fatG * 0.12),
          fiber_g: Math.round(fiberG * 0.15),
          glycemic_load: 'Baja',
          plate_split: { vegetables: 25, protein: 45, carbs: 20, fats: 10 },
          clinical_note: 'Fraccionamiento proteico para preservar masa magra.',
        },
        {
          id: `meal-ai-${Date.now()}-3`,
          slot: 'Almuerzo',
          time: '12:45',
          title: 'Casado clínico con pescado a la plancha y ensalada abundante',
          foods: '150 g de corvina o tilapia a la plancha, 1/2 taza de arroz integral, 1/2 taza de frijoles tiernos, 2 tazas de ensalada fresca con aceite de oliva y limón',
          kcal: Math.round(kcalTarget * 0.30),
          protein_g: Math.round(proteinG * 0.30),
          carbs_g: Math.round(carbsG * 0.30),
          fat_g: Math.round(fatG * 0.27),
          fiber_g: Math.round(fiberG * 0.30),
          glycemic_load: 'Moderada-Baja',
          plate_split: { vegetables: 45, protein: 30, carbs: 18, fats: 7 },
          clinical_note: 'Estructura de plato saludable con énfasis en fibra soluble y proteína magra.',
        },
        {
          id: `meal-ai-${Date.now()}-4`,
          slot: 'Merienda PM',
          time: '16:00',
          title: 'Fruta fresca con semillas o almendras naturales',
          foods: '1 manzana verde mediana o 1 taza de papaya picada con 20 g de almendras sin sal',
          kcal: Math.round(kcalTarget * 0.11),
          protein_g: Math.round(proteinG * 0.08),
          carbs_g: Math.round(carbsG * 0.14),
          fat_g: Math.round(fatG * 0.15),
          fiber_g: Math.round(fiberG * 0.14),
          glycemic_load: 'Baja',
          plate_split: { vegetables: 35, protein: 15, carbs: 30, fats: 20 },
          clinical_note: 'Controla el apetito vespertino sin picos de insulina.',
        },
        {
          id: `meal-ai-${Date.now()}-5`,
          slot: 'Cena',
          time: '19:00',
          title: 'Pechuga de pollo al limón con vegetales salteados y camote',
          foods: '140 g de pechuga de pollo, 1.5 tazas de brócoli y zucchini salteados en 1 cdta de aceite de oliva, 90 g de camote asado',
          kcal: Math.round(kcalTarget * 0.23),
          protein_g: Math.round(proteinG * 0.26),
          carbs_g: Math.round(carbsG * 0.21),
          fat_g: Math.round(fatG * 0.20),
          fiber_g: Math.round(fiberG * 0.16),
          glycemic_load: 'Baja',
          plate_split: { vegetables: 45, protein: 35, carbs: 13, fats: 7 },
          clinical_note: 'Cena de digestión ligera orientada a recuperación nocturna.',
        },
      ];

      const fallback = {
        ai_nutrition_summary: `Plan alimentario clínico de ${kcalTarget} kcal (${proteinG} g proteína, ${carbsG} g carbohidratos, ${fatG} g grasas) bajo patrón ${dietaryPattern}, adaptado al perfil metabólico y antecedentes de ${patient.user?.full_name || 'el paciente'}.`,
        clinical_precautions: `Mantener hidratación diaria de ${waterMlTarget} ml y respetar las alergias o intolerancias registradas (${allergiesIntolerances || patient.allergies || 'ninguna alimentaria'}).`,
        shopping_highlights: ['Corvina o pechuga de pollo magra', 'Frijoles negros y arroz integral', 'Espinaca, brócoli, zucchini y aguacate', 'Yogur griego natural, chía y almendras'],
        meals: fallbackMeals,
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista Senior en Nutrición Clínica y Metabolismo de Higea Costa Rica.
Diseña un plan alimentario personalizado de 5 tiempos (Desayuno, Merienda AM, Almuerzo, Merienda PM, Cena) con alimentos reales, accesibles en Costa Rica/Latinoamérica, ajustado a las metas calóricas y de macronutrientes, patologías crónicas, interacciones fármaco-nutriente, alergias/intolerancias y biomarcadores del paciente.

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "ai_nutrition_summary": "Síntesis nutricional ejecutiva (2 a 3 oraciones) en texto plano",
  "clinical_precautions": "Precauciones clínicas e interacciones fármaco-nutriente (2 oraciones) en texto plano",
  "shopping_highlights": ["Alimento clave 1", "Alimento clave 2", "Alimento clave 3", "Alimento clave 4"],
  "meals": [
    {
      "slot": "Desayuno | Merienda AM | Almuerzo | Merienda PM | Cena",
      "time": "07:00",
      "title": "Nombre apetitoso y clínico del plato",
      "foods": "Lista detallada con gramos o porciones caseras claras",
      "kcal": 420,
      "protein_g": 28,
      "carbs_g": 40,
      "fat_g": 16,
      "fiber_g": 8,
      "glycemic_load": "Baja | Moderada-Baja | Moderada",
      "plate_split": { "vegetables": 40, "protein": 30, "carbs": 20, "fats": 10 },
      "clinical_note": "Justificación metabólica breve en texto plano"
    }
  ]
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${age} años · Sexo: ${patient.gender || 'N/D'} · Condiciones crónicas: ${patient.chronic_conditions || 'Ninguna'} · Alergias generales: ${patient.allergies || 'Ninguna'} · Alergias/intolerancias alimentarias: ${allergiesIntolerances || rec?.allergies_intolerances || 'Ninguna'}.
MEDICACIÓN ACTIVA: ${meds}.
ANTROPOMETRÍA ACTUAL: Peso ${rec?.weight_kg ?? 70} kg, Estatura ${rec?.height_cm ?? 170} cm, Cintura ${rec?.waist_cm ?? 84} cm, Grasa corporal ${rec?.body_fat_pct ?? 24}%, Masa muscular ${rec?.muscle_mass_pct ?? 38}%, Grasa visceral nivel ${rec?.visceral_fat_level ?? 7}.
BIOMARCADORES: ${Object.keys(labs).length ? JSON.stringify(labs) : 'Sin laboratorios recientes'}.
OBJETIVO NUTRICIONAL: ${primaryGoal || rec?.primary_goal || 'Salud metabólica integral'}.
PATRÓN DIETARIO: ${dietaryPattern}.
METAS DIARIAS: ${kcalTarget} kcal · Proteína ${proteinG} g · Carbohidratos ${carbsG} g · Grasas ${fatG} g · Fibra ${fiberG} g · Agua ${waterMlTarget} ml.
NOTAS DEL NUTRICIONISTA: ${clinicalNotes || 'Ninguna'}.`,
        responseJson: true,
        temperature: 0.25,
        maxTokens: 2000,
        timeoutMs: 36000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && Array.isArray(llm.content.meals)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const rawMeals = Array.isArray(parsed.meals) && parsed.meals.length >= 3 ? parsed.meals : fallback.meals;
      const cleanMeals = rawMeals.slice(0, 6).map((m, idx) => ({
        id: m.id || `meal-ai-${Date.now()}-${idx + 1}`,
        slot: sanitizePlain(m.slot || `Tiempo ${idx + 1}`),
        time: sanitizePlain(m.time || '12:00'),
        title: sanitizePlain(m.title || 'Tiempo de comida equilibrado'),
        foods: sanitizePlain(m.foods || ''),
        kcal: Math.max(50, Math.round(Number(m.kcal) || 350)),
        protein_g: Math.max(0, Math.round(Number(m.protein_g) || 20)),
        carbs_g: Math.max(0, Math.round(Number(m.carbs_g) || 35)),
        fat_g: Math.max(0, Math.round(Number(m.fat_g) || 12)),
        fiber_g: Math.max(0, Math.round(Number(m.fiber_g) || 6)),
        glycemic_load: sanitizePlain(m.glycemic_load || 'Baja'),
        plate_split: normalizePlateSplit(m.plate_split),
        clinical_note: sanitizePlain(m.clinical_note || ''),
      }));

      const finalSummary = sanitizePlain(parsed.ai_nutrition_summary || fallback.ai_nutrition_summary);
      const finalPrecautions = sanitizePlain(parsed.clinical_precautions || fallback.clinical_precautions);

      // Persistir directamente en MySQL (nutrition_records)
      const existing = await db.NutritionRecord.findOne({ where: { patient_id: patient.id } });
      if (existing) {
        await existing.update({
          doctor_id: user.id,
          primary_goal: primaryGoal || existing.primary_goal,
          dietary_pattern: dietaryPattern || existing.dietary_pattern,
          kcal_target: Number(kcalTarget) || existing.kcal_target,
          protein_g: Number(proteinG) || existing.protein_g,
          carbs_g: Number(carbsG) || existing.carbs_g,
          fat_g: Number(fatG) || existing.fat_g,
          fiber_g: Number(fiberG) || existing.fiber_g,
          water_ml_target: Number(waterMlTarget) || existing.water_ml_target,
          allergies_intolerances: allergiesIntolerances || existing.allergies_intolerances,
          clinical_precautions: finalPrecautions,
          ai_nutrition_summary: finalSummary,
          meal_plan_json: cleanMeals,
        });
      } else {
        await db.NutritionRecord.create({
          patient_id: patient.id,
          tenant_id: user.tenant_id || patient.tenant_id || 1,
          doctor_id: user.id,
          primary_goal: primaryGoal || 'Salud metabólica integral',
          dietary_pattern: dietaryPattern,
          kcal_target: Number(kcalTarget) || 1900,
          protein_g: Number(proteinG) || 120,
          carbs_g: Number(carbsG) || 195,
          fat_g: Number(fatG) || 65,
          fiber_g: Number(fiberG) || 30,
          water_ml_target: Number(waterMlTarget) || 2400,
          allergies_intolerances: allergiesIntolerances || '',
          clinical_precautions: finalPrecautions,
          ai_nutrition_summary: finalSummary,
          meal_plan_json: cleanMeals,
          anthropometry_history_json: [],
          biochemical_markers_json: {},
          food_diary_notes_json: [],
        });
      }

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          saved_to_patient: true,
          ai_nutrition_summary: finalSummary,
          clinical_precautions: finalPrecautions,
          shopping_highlights: Array.isArray(parsed.shopping_highlights)
            ? parsed.shopping_highlights.slice(0, 6).map(sanitizePlain)
            : fallback.shopping_highlights,
          meals: cleanMeals,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

const VALID_VISUAL_TYPES = new Set([
  'cracker', 'bread', 'pizza', 'burger', 'pasta', 'tortilla', 'cheese',
  'chicken', 'meat', 'fish', 'salmon', 'egg_scrambled', 'egg_fried',
  'pinto', 'rice', 'sweet_potato', 'plantain', 'avocado', 'salad',
  'fruit', 'banana', 'nuts', 'yogurt',
]);

function inferVisualTypeFromName(name = '') {
  const n = String(name).toLowerCase();
  if (/galleta|cracker|soda|mar[ií]a|cookie/.test(n)) return 'cracker';
  if (/pizza/.test(n)) return 'pizza';
  if (/hamburguesa|burger/.test(n)) return 'burger';
  if (/pasta|espagueti|fideo|lasa[nñ]a|macarr[oó]n/.test(n)) return 'pasta';
  if (/tortilla|taco|empanada|arepa|burrito|quesadilla/.test(n)) return 'tortilla';
  if (/pan|tostada|s[aá]ndwich|emparedado|bagel|croissant/.test(n)) return 'bread';
  if (/queso|natilla|crema|reques[oó]n|cuajada/.test(n)) return 'cheese';
  if (/salm[oó]n/.test(n)) return 'salmon';
  if (/pescado|corvina|tilapia|at[uú]n|trucha|ceviche|camar[oó]n/.test(n)) return 'fish';
  if (/pollo|pechuga|pavo/.test(n)) return 'chicken';
  if (/carne|bistec|res|cerdo|lomito|chuleta|jam[oó]n|salchicha/.test(n)) return 'meat';
  if (/huevo.*frito|frito.*huevo|estrellado/.test(n)) return 'egg_fried';
  if (/huevo|omelette|tortilla de huevo/.test(n)) return 'egg_scrambled';
  if (/pinto|frijol|lenteja|garbanzo/.test(n)) return 'pinto';
  if (/arroz|quinoa|cusc[uú]s/.test(n)) return 'rice';
  if (/pl[aá]tano|maduro/.test(n)) return 'plantain';
  if (/camote|papa|patata|yuca|pur[eé]/.test(n)) return 'sweet_potato';
  if (/aguacate|guacamole/.test(n)) return 'avocado';
  if (/banano|pl[aá]tano verde/.test(n)) return 'banana';
  if (/almendra|nuez|nueces|man[ií]|semilla|pistacho|mara[nñ][oó]n/.test(n)) return 'nuts';
  if (/yogur|avena|batido|smoothie|cereal/.test(n)) return 'yogurt';
  if (/manzana|fresa|papaya|pi[nñ]a|sand[ií]a|mel[oó]n|mango|uva|pera|naranja|fruta/.test(n)) return 'fruit';
  if (/ensalada|vegetal|br[oó]coli|espinaca|lechuga|tomate|pepino|zanahoria|repollo|zucchini|verdura/.test(n)) return 'salad';
  return 'cracker';
}

function inferCategoryFromVisual(visualType) {
  if (['salad'].includes(visualType)) return 'vegetables';
  if (['chicken', 'meat', 'fish', 'salmon', 'egg_scrambled', 'egg_fried', 'cheese', 'yogurt'].includes(visualType)) return 'protein';
  if (['avocado', 'nuts'].includes(visualType)) return 'fats';
  return 'carbs';
}

function hasExplicitPortions(text = '') {
  return /\b(\d+|un|una|dos|tres|cuatro|medio|media|cuarto|taza|tazas|cucharada|cucharadas|cdta|cda|gramo|gramos|gr|g\b|oz|porci[oó]n|porciones|rebanada|rebanadas|tajada|tajadas|pedazo|pedazos|unidad|unidades)\b/i.test(text);
}

function isBeverageOnly(name = '') {
  return /^(caf[eé]|agua|gaseosa|refresco|fresco|jugo|t[eé]|leche|coca|bebida|infusi[oó]n)\b/i.test(String(name).trim());
}

function fallbackExtractItemsFromText(cleanText) {
  const parts = String(cleanText || '')
    .split(/(?:,|\by\b|\bcon\b|\be\b|\+)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !isBeverageOnly(s));

  const unique = parts.slice(0, 6);
  if (!unique.length) {
    return [{ name: cleanText.slice(0, 32), visual_type: inferVisualTypeFromName(cleanText), category: 'carbs', share_pct: 100 }];
  }
  const basePct = Math.floor(100 / unique.length);
  return unique.map((raw, idx) => {
    const visual_type = inferVisualTypeFromName(raw);
    return {
      name: raw.charAt(0).toUpperCase() + raw.slice(1),
      visual_type,
      category: inferCategoryFromVisual(visual_type),
      share_pct: idx === unique.length - 1 ? 100 - basePct * (unique.length - 1) : basePct,
    };
  });
}

function normalizeDetectedItems(rawItems, cleanText) {
  const validCat = new Set(['vegetables', 'protein', 'carbs', 'fats']);
  let list = Array.isArray(rawItems)
    ? rawItems
        .filter((it) => it && it.name && !isBeverageOnly(it.name))
        .slice(0, 6)
        .map((it) => {
          const name = sanitizePlain(it.name);
          const vRaw = String(it.visual_type || '').trim().toLowerCase();
          const visual_type = VALID_VISUAL_TYPES.has(vRaw) ? vRaw : inferVisualTypeFromName(name);
          const catRaw = String(it.category || '').trim().toLowerCase();
          const category = validCat.has(catRaw) ? catRaw : inferCategoryFromVisual(visual_type);
          return {
            name,
            visual_type,
            category,
            share_pct: Math.max(1, Number(it.share_pct) || 0),
          };
        })
    : [];

  if (!list.length) {
    list = fallbackExtractItemsFromText(cleanText);
  }

  // Si el usuario NO indicó porciones/cantidades, dividir el plato en partes iguales entre los alimentos añadidos
  const explicitPortions = hasExplicitPortions(cleanText);
  if (!explicitPortions) {
    const even = Math.floor(100 / list.length);
    list = list.map((it, idx) => ({
      ...it,
      share_pct: idx === list.length - 1 ? 100 - even * (list.length - 1) : even,
    }));
  } else {
    const sum = list.reduce((acc, it) => acc + it.share_pct, 0) || 100;
    let acc = 0;
    list = list.map((it, idx) => {
      if (idx === list.length - 1) return { ...it, share_pct: Math.max(1, 100 - acc) };
      const pct = Math.max(5, Math.round((it.share_pct / sum) * 100));
      acc += pct;
      return { ...it, share_pct: pct };
    });
  }

  // Derivar plate_split directamente desde los alimentos reales del plato (0% en categorías ausentes)
  const split = { vegetables: 0, protein: 0, carbs: 0, fats: 0 };
  list.forEach((it) => {
    split[it.category] = (split[it.category] || 0) + it.share_pct;
  });

  return { detected_items: list, plate_split: split };
}

/**
 * Agente IA de Nutrición 2: Escáner Nutricional de Comidas (Recordatorio 24h por Voz o Texto -> Plato 3D + Swaps)
 */
async function runNutritionPlateAnalyzer({ user, patientId, mealDescription = '', mealSlot = 'Almuerzo' }) {
  const cleanText = String(mealDescription || '').trim();
  if (cleanText.length < 4) {
    throw new AppError('Describe o dicta los alimentos consumidos para analizar el plato con IA.', 400, 'MEAL_TEXT_REQUIRED');
  }

  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ...(db.NutritionRecord ? [{ model: db.NutritionRecord, as: 'nutritionRecord', required: false }] : []),
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'nutrition_plate_analyzer',
    user,
    patientId: patient.id,
    inputPayload: { mealSlot, length: cleanText.length },
    handler: async () => {
      const rec = patient.nutritionRecord;
      const meds = (patient.medications || []).map((m) => m.name).join(', ') || 'Ninguna';
      const fallbackItems = fallbackExtractItemsFromText(cleanText);
      const fallbackNorm = normalizeDetectedItems(fallbackItems, cleanText);

      const fallback = {
        meal_score: 72,
        kcal: 420,
        protein_g: 16,
        carbs_g: 44,
        fat_g: 18,
        fiber_g: 5,
        glycemic_impact: 'Moderado',
        detected_items: fallbackNorm.detected_items,
        plate_split: fallbackNorm.plate_split,
        clinical_verdict: 'Comida analizada según los alimentos indicados, con oportunidad de equilibrar fibra y proteína magra.',
        condition_alert: patient.chronic_conditions ? `Vigilar carga glucémica y sodio considerando ${patient.chronic_conditions}.` : 'Sin alertas críticas inmediatas.',
        healthy_swaps: [
          'Añadir al menos 1.5 tazas de ensalada fresca o vegetales verdes para amortiguar la respuesta glucémica.',
          'Incluir una fuente de proteína magra si el plato carece de ella para mejorar la saciedad.',
          'Acompañar con agua pura o infusión sin azúcar en lugar de bebidas azucaradas.',
        ],
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Análisis Bromatológico y Nutrición Clínica IA de Higea Costa Rica.
Analiza EXCLUSIVAMENTE los alimentos descritos o dictados por voz por el paciente/nutricionista.

REGLAS CRÍTICAS PARA EL PLATO 3D (detected_items):
1. Lista ÚNICAMENTE los alimentos sólidos que el usuario realmente mencionó (NO inventes pollo, arroz ni vegetales que no estén en el texto; omite bebidas líquidas de detected_items pero sí cuéntalas en kcal y macros).
2. Si el usuario NO dio cantidades ni porciones (ejemplo: "galleta con aguacate"), divide share_pct en PARTES IGUALES entre los alimentos sólidos añadidos (ej. 50 y 50). Si sí dio cantidades, asigna share_pct proporcional sumando exactamente 100.
3. Elige para cada alimento el visual_type exacto de esta lista cerrada:
   cracker (galletas), bread (pan/tostada/sándwich), pizza, burger (hamburguesa), pasta, tortilla (tortilla/empanada/taco), cheese (queso/natilla), chicken (pollo/pechuga), meat (carne/bistec/cerdo), fish (pescado/corvina/tilapia/atún), salmon, egg_scrambled (huevo revuelto), egg_fried (huevo frito), pinto (gallo pinto/frijoles), rice (arroz/quinoa), sweet_potato (camote/papa/yuca), plantain (plátano maduro), avocado (aguacate), salad (ensalada/vegetales/brócoli), fruit (manzana/fresas/fruta), banana (banano), nuts (almendras/nueces/maní), yogurt (yogur/avena).
4. category debe ser exactamente uno de: "vegetables", "protein", "carbs", "fats".

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "meal_score": 68,
  "kcal": 320,
  "protein_g": 6,
  "carbs_g": 28,
  "fat_g": 18,
  "fiber_g": 5,
  "glycemic_impact": "Bajo | Moderado | Alto",
  "detected_items": [
    { "name": "Galleta", "visual_type": "cracker", "category": "carbs", "share_pct": 50 },
    { "name": "Aguacate", "visual_type": "avocado", "category": "fats", "share_pct": 50 }
  ],
  "clinical_verdict": "Evaluación nutricional clara de 2 oraciones en texto plano",
  "condition_alert": "Alerta específica según enfermedades crónicas, alergias o medicación del paciente",
  "healthy_swaps": ["Cambio saludable concreto 1", "Cambio saludable concreto 2", "Cambio saludable concreto 3"]
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Condiciones crónicas: ${patient.chronic_conditions || 'Ninguna'} · Alergias/Intolerancias: ${rec?.allergies_intolerances || patient.allergies || 'Ninguna'} · Medicación: ${meds} · Objetivo nutricional: ${rec?.primary_goal || 'Control metabólico'}.
TIEMPO DE COMIDA: ${mealSlot}.
ALIMENTOS CONSUMIDOS (VOZ O TEXTO): "${cleanText}"`,
        responseJson: true,
        temperature: 0.15,
        maxTokens: 850,
        timeoutMs: 26000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && parsedValid(llm.content)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const normalized = normalizeDetectedItems(parsed.detected_items, cleanText);

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          meal_slot: mealSlot,
          meal_score: Math.max(0, Math.min(100, Math.round(Number(parsed.meal_score ?? fallback.meal_score)))),
          kcal: Math.max(20, Math.round(Number(parsed.kcal ?? fallback.kcal))),
          protein_g: Math.max(0, Math.round(Number(parsed.protein_g ?? fallback.protein_g))),
          carbs_g: Math.max(0, Math.round(Number(parsed.carbs_g ?? fallback.carbs_g))),
          fat_g: Math.max(0, Math.round(Number(parsed.fat_g ?? fallback.fat_g))),
          fiber_g: Math.max(0, Math.round(Number(parsed.fiber_g ?? fallback.fiber_g))),
          glycemic_impact: sanitizePlain(parsed.glycemic_impact || fallback.glycemic_impact),
          detected_items: normalized.detected_items,
          plate_split: normalized.plate_split,
          clinical_verdict: sanitizePlain(parsed.clinical_verdict || fallback.clinical_verdict),
          condition_alert: sanitizePlain(parsed.condition_alert || fallback.condition_alert),
          healthy_swaps: Array.isArray(parsed.healthy_swaps) && parsed.healthy_swaps.length
            ? parsed.healthy_swaps.slice(0, 4).map(sanitizePlain)
            : fallback.healthy_swaps,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

function parsedValid(obj) {
  return Boolean(obj && (obj.kcal != null || obj.clinical_verdict));
}

/**
 * Agente IA de Nutrición 3: Proyección Metabólica 3D a 12 Semanas e Interacciones Fármaco-Nutriente
 */
async function runNutritionMetabolicPrognosis({ user, patientId }) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ...(db.NutritionRecord ? [{ model: db.NutritionRecord, as: 'nutritionRecord', required: false }] : []),
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'nutrition_metabolic_prognosis',
    user,
    patientId: patient.id,
    inputPayload: { patient_id: patient.id },
    handler: async () => {
      const rec = patient.nutritionRecord;
      const weight = Number(rec?.weight_kg) || 70;
      const bodyFat = Number(rec?.body_fat_pct) || 24;
      const muscle = Number(rec?.muscle_mass_pct) || 38;
      const waist = Number(rec?.waist_cm) || 84;
      const visceral = Number(rec?.visceral_fat_level) || 7;
      const goal = String(rec?.primary_goal || '').toLowerCase();
      const isGain = /ganancia|aument|hipertrof|subir/.test(goal);

      const projWeight = Number((isGain ? weight + 2.6 : Math.max(46, weight - 4.2)).toFixed(1));
      const projFat = Number((isGain ? Math.max(10, bodyFat - 0.5) : Math.max(11, bodyFat - 3.6)).toFixed(1));
      const projMuscle = Number(Math.min(54, muscle + (isGain ? 2.4 : 1.3)).toFixed(1));
      const projWaist = Number((isGain ? waist : Math.max(60, waist - 5.2)).toFixed(1));
      const projVisceral = Math.max(2, isGain ? visceral : visceral - 2);

      const meds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Sin medicación activa';

      const fallback = {
        projected_12w: {
          weight_kg: projWeight,
          body_fat_pct: projFat,
          muscle_mass_pct: projMuscle,
          waist_cm: projWaist,
          visceral_fat_level: projVisceral,
        },
        metabolic_score: Math.max(45, Math.min(96, Math.round(92 - visceral * 2.2))),
        prognosis_summary: `Siguiendo el plan de ${rec?.kcal_target || 1900} kcal diarias y ${rec?.protein_g || 120} g de proteína, se proyecta en 12 semanas alcanzar ${projWeight} kg con ${projFat} por ciento de grasa corporal y ${projMuscle} por ciento de masa muscular.`,
        drug_nutrient_alerts: meds !== 'Sin medicación activa'
          ? [`Revisar posibles interacciones fármaco-nutriente con ${meds} (ej. vitamina B12, magnesio y horarios con comidas).`]
          : ['Sin medicación activa registrada con interacciones nutricionales conocidas.'],
        milestones: [
          'Semana 4: Estabilización de apetito, hidratación óptima y reducción inicial de inflamación abdominal.',
          'Semana 8: Descenso medible en circunferencia de cintura y mejoría en niveles de energía.',
          'Semana 12: Consolidación de composición corporal proyectada y reevaluación de biomarcadores.',
        ],
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Metabolismo y Nutrición Clínica Predictiva de Higea Costa Rica.
Calcula una proyección realista y clínicamente segura a 12 semanas de composición corporal (peso, porcentaje de grasa, masa muscular, cintura y grasa visceral) según las métricas reales del paciente, su meta calórica, patologías crónicas y medicación activa. Incluye alertas reales de interacciones fármaco-nutriente.

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "projected_12w": {
    "weight_kg": 79.8,
    "body_fat_pct": 24.5,
    "muscle_mass_pct": 39.2,
    "waist_cm": 92.0,
    "visceral_fat_level": 9
  },
  "metabolic_score": 78,
  "prognosis_summary": "Síntesis metabólica proyectada a 12 semanas (2 a 3 oraciones) en texto plano",
  "drug_nutrient_alerts": ["Interacción fármaco-nutriente o precaución metabólica concreta"],
  "milestones": ["Hito semana 4", "Hito semana 8", "Hito semana 12"]
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Crónicas: ${patient.chronic_conditions || 'Ninguna'} · Medicación: ${meds}.
ACTUAL: Peso ${weight} kg, Estatura ${rec?.height_cm ?? 170} cm, Grasa ${bodyFat}%, Músculo ${muscle}%, Cintura ${waist} cm, Grasa visceral ${visceral}.
META: ${rec?.primary_goal || 'Salud metabólica'} · Plan ${rec?.kcal_target || 1900} kcal (P:${rec?.protein_g || 120}g, C:${rec?.carbs_g || 195}g, G:${rec?.fat_g || 65}g).
BIOMARCADORES: ${JSON.stringify(rec?.biochemical_markers_json || {})}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 700,
        timeoutMs: 26000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.projected_12w
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const p12 = parsed.projected_12w || fallback.projected_12w;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          projected_12w: {
            weight_kg: Number((Number(p12.weight_kg) || projWeight).toFixed(1)),
            body_fat_pct: Number((Number(p12.body_fat_pct) || projFat).toFixed(1)),
            muscle_mass_pct: Number((Number(p12.muscle_mass_pct) || projMuscle).toFixed(1)),
            waist_cm: Number((Number(p12.waist_cm) || projWaist).toFixed(1)),
            visceral_fat_level: Math.max(1, Math.min(20, Math.round(Number(p12.visceral_fat_level) || projVisceral))),
          },
          metabolic_score: Math.max(20, Math.min(100, Math.round(Number(parsed.metabolic_score ?? fallback.metabolic_score)))),
          prognosis_summary: sanitizePlain(parsed.prognosis_summary || fallback.prognosis_summary),
          drug_nutrient_alerts: Array.isArray(parsed.drug_nutrient_alerts) && parsed.drug_nutrient_alerts.length
            ? parsed.drug_nutrient_alerts.slice(0, 4).map(sanitizePlain)
            : fallback.drug_nutrient_alerts,
          milestones: Array.isArray(parsed.milestones) && parsed.milestones.length
            ? parsed.milestones.slice(0, 4).map(sanitizePlain)
            : fallback.milestones,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

module.exports = {
  runNutritionMealPlanner,
  runNutritionPlateAnalyzer,
  runNutritionMetabolicPrognosis,
};
