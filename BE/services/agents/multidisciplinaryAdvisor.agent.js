'use strict';

const db = require('../../models');
const { AppError } = require('../../middlewares/error.middleware');
const { executeAuditedAgent } = require('./baseAgent');
const { callLLM, parseJsonFromLLM } = require('./llm.client');

const ORTHODONTICS_DENTAL_SYSTEM_PROMPT = `Eres el Especialista Clínico en Ortodoncia y Odontología de Higea Costa Rica.
Tu alcance es ESTRICTAMENTE odontológico, ortodóntico y de seguridad farmacológica en sillón dental (anestesia local, antibióticos/analgésicos odontológicos, periodoncia, rehabilitación oral y ortodoncia).

REGLAS CLÍNICAS ESTRICTAS DE PRIVACIDAD Y ESPECIALIDAD:
1. Trabaja EXCLUSIVAMENTE dentro del ámbito de Ortodoncia y Odontología. NO menciones, diagnostiques ni opines sobre estudios o patologías ajenas al consultorio dental (como TAC torácicos, neumología, cardiología externa, nefrología, etc.).
2. Utiliza las alergias, condiciones sistémicas y medicamentos activos del paciente ÚNICAMENTE para evaluar seguridad en el sillón odontológico (elección de anestésicos locales/vasoconstrictor, antibióticos y analgésicos dentales, control glucémico o sangrado gingival durante citas dentales).
3. NUNCA inventes alergias, diagnósticos ni medicamentos que no figuren en el expediente proporcionado.
4. Si un campo indica "Ninguna registrada" / "Ninguna conocida" / "Sin medicación activa", indícalo brevemente sin generar alertas falsas.
5. En "specialist_recommendations", incluye únicamente subespecialidades odontológicas relevantes (Ortodoncia, Periodoncia, Endodoncia, Rehabilitación Oral, Farmacología Odontológica).
6. Redacta en español clínico claro y profesional de Costa Rica.
7. Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown extra) con las claves exactas solicitadas.`;

function isOtherMedicalBranchText(text) {
  return /tor[aá]cic|pulmon|n[oó]dulo|cardio|renal|hemograma|lip[ií]dic|metab[oó]lic|abdomen|cerebral|hep[aá]tic|gastro|tiroid|neumolog|nefrolog|ecograf[ií]a|radiograf[ií]a\s+(?:de\s+t[oó]rax|digital)|contraste\s+yodado|ultrasonido|obst[eé]tric|doppler|aedf|redf|tibia|peron[eé]|antebrazo|c[uú]bito|pierna|columna\s+(?:lumbar|cervical|tor[aá]cica)|vertebr|\bl[1-5]\b|costal|costilla|senos\s+paranasales|hemosinus|cigom[aá]tic|colelitiasis|ves[ií]cula|lito\s+vesicular|[ií]leo|hidroa[eé]reo|quiste\s+(?:hep[aá]tic|renal|cortical)|hepatorrenal|rayos\s*x|tomograf[ií]a|\btac\b|im[aá]genes\s+m[eé]dicas|traumatolog|extremidades|f[eé]mur|h[uú]mero|rodilla|tobillo|pelvis|creatinina|hba1c/i.test(
    String(text || '')
  );
}

function isDentalSpecificText(text) {
  return /odont|ortodon|caries|\bfdi\b|pieza\s*#|endodon|periodon|gingiv|bruxismo|maloclus|oclusi[oó]n\s+(?:dental|clase)|intraoral|alineador|molar(?:es)?\b|incisivo|premolar|coronas?\s+zirconio|esc[aá]ner\s+dental|\bdental(?:es)?\b|panor[aá]mica\s+dental|ortopantomograf|cefalometr|arcada\s+(?:dental|dentaria|superior|inferior)|sonrisa|sill[oó]n\s+dental|brackets|rehabilitaci[oó]n\s+oral|destartraje|profilaxis\s+(?:dental|oral|bucal)|pr[oó]tesis\s+dental/i.test(
    String(text || '')
  );
}

function isDentalAreaName(area) {
  return /ortodon|odont|periodon|endodon|maxilo|dental|rehabilitaci[oó]n oral/i.test(String(area || ''));
}

function isImagingAreaName(area) {
  return /im[aá]genes|radiolog|ultrasonid|rayos\s*x|doppler/i.test(String(area || ''));
}

function isPhysioAreaName(area) {
  return /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol|terapia\s+f[ií]sica/i.test(String(area || ''));
}

function isNutritionAreaName(area) {
  return /nutrici[oó]n|diet[eé]t|metabolis/i.test(String(area || ''));
}

function isGeneralMedAreaName(area) {
  return /medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar|consulta\s+general/i.test(String(area || ''));
}

const GENERAL_MEDICINE_SYSTEM_PROMPT = `Eres el Especialista en Medicina General y Atención Primaria de Higea Costa Rica.
Tu alcance es ESTRICTAMENTE de Medicina General, Atención Primaria, Signos Vitales, Control de Enfermedades Crónicas, Diagnóstico CIE-10, Farmacología Clínica y Medicina Preventiva.

REGLAS CLÍNICAS ESTRICTAS DE PRIVACIDAD Y ESPECIALIDAD:
1. Trabaja EXCLUSIVAMENTE dentro del ámbito de Medicina General y Atención Primaria. PROHIBIDO mencionar, inferir u opinar sobre odontología, ortodoncia, piezas dentales, sillón dental, rayos X externos de otra área, fisioterapia/goniometría o planes dietéticos de nutrición externa.
2. Utiliza las alergias, condiciones crónicas y medicación activa del paciente ÚNICAMENTE para su seguridad en consulta de Medicina General (prescripción segura, control tensional/glucémico, signos de alarma y medicina preventiva).
3. NUNCA inventes alergias, diagnósticos ni medicamentos que no figuren en el expediente proporcionado.
4. En "specialist_recommendations", incluye únicamente subáreas pertinentes a Medicina General / Atención Primaria (ej. Control Cardiometabólico, Medicina Preventiva, Farmacovigilancia, Seguimiento Clínico).
5. Redacta en español clínico claro y profesional de Costa Rica en texto plano (sin Markdown, sin asteriscos ni viñetas con guiones).
6. Responde EXCLUSIVAMENTE con un objeto JSON válido con las claves exactas solicitadas.`;

const NUTRITION_DOCTOR_SYSTEM_PROMPT = `Eres el Especialista Clínico en Nutrición Clínica y Metabolismo de Higea Costa Rica.
Tu alcance es ESTRICTAMENTE de Nutrición Clínica, Metabolismo, Antropometría, Composición Corporal, Dietoterapia, Alergias/Intolerancias Alimentarias, Biomarcadores Nutricionales e Interacciones Fármaco-Nutriente.

REGLAS CLÍNICAS ESTRICTAS DE PRIVACIDAD Y ESPECIALIDAD:
1. Trabaja EXCLUSIVAMENTE dentro del ámbito de Nutrición Clínica y Metabolismo. PROHIBIDO mencionar, inferir u opinar sobre odontología, ortodoncia, dientes, sillón dental, profilaxis bucal, rayos X, ultrasonido, TAC o fisioterapia/goniometría.
2. Utiliza las alergias, condiciones sistémicas (ej. diabetes tipo 2, hipertensión, dislipidemia, asma) y medicamentos activos del paciente ÚNICAMENTE para evaluar dietoterapia, carga glucémica, alergias/intolerancias alimentarias e interacciones fármaco-nutriente (ej. metformina y vitamina B12, estatinas y coenzima Q10, anticoagulantes y vitamina K).
3. NUNCA inventes alergias, diagnósticos ni medicamentos que no figuren en el expediente proporcionado.
4. Si un campo indica "Ninguna registrada" / "Sin medicación activa", indícalo brevemente sin generar alertas falsas.
5. En "specialist_recommendations", incluye ÚNICAMENTE subáreas de nutrición clínica (ej. Nutrición Metabólica, Dietoterapia Clínica, Farmaconutrición, Educación Alimentaria y Composición Corporal).
6. Redacta en español clínico claro y profesional de Costa Rica en texto plano (sin Markdown, sin asteriscos ni viñetas con guiones).
7. Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown extra) con las claves exactas solicitadas.`;

const PHYSIO_DOCTOR_SYSTEM_PROMPT = `Eres el Especialista Clínico en Fisioterapia y Rehabilitación Funcional de Higea Costa Rica.
Tu alcance es ESTRICTAMENTE de Fisioterapia, Biomecánica, Terapia Manual, Ejercicio Terapéutico, Control Motor, Goniometría (ROM), Escala EVA y seguridad cardiopulmonar/musculoesquelética durante sesiones de rehabilitación.

REGLAS CLÍNICAS ESTRICTAS DE PRIVACIDAD Y ESPECIALIDAD:
1. Trabaja EXCLUSIVAMENTE dentro del ámbito de Fisioterapia y Rehabilitación Funcional. PROHIBIDO mencionar, inferir u opinar sobre odontología, ortodoncia, dientes, piezas FDI, caries, sillón dental, profilaxis bucal, presupuestos dentales, rayos X, ultrasonido, TAC o medicina interna ajena a la sesión de rehabilitación.
2. Utiliza las alergias, condiciones sistémicas (ej. asma, hipertensión, diabetes) y medicamentos activos del paciente ÚNICAMENTE para evaluar seguridad durante sesiones de fisioterapia (esfuerzo físico, control respiratorio/broncodilatador disponible, cremas/geles tópicos, vendaje neuromuscular, electroterapia o termoterapia).
3. NUNCA inventes alergias, diagnósticos ni medicamentos que no figuren en el expediente proporcionado.
4. Si un campo indica "Ninguna registrada" / "Sin medicación activa", indícalo brevemente sin generar alertas falsas.
5. En "specialist_recommendations", incluye ÚNICAMENTE subáreas de fisioterapia y rehabilitación funcional (ej. Fisioterapia Musculoesquelética, Ejercicio Terapéutico, Terapia Manual, Seguridad Cardiopulmonar en Rehabilitación, Ergonomía y Reeducación Postural).
6. Redacta en español clínico claro y profesional de Costa Rica en texto plano (sin Markdown, sin asteriscos ni viñetas con guiones).
7. Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown extra) con las claves exactas solicitadas.`;

const IMAGING_DOCTOR_SYSTEM_PROMPT = `Eres el Especialista Clínico en Imágenes Médicas y Radiología Diagnóstica de Higea Costa Rica.
Tu alcance es ESTRICTAMENTE de Imágenes Médicas: Rayos X Digitales, Ultrasonido General, Doppler Vascular, Tomografía Axial Computarizada (TAC) y seguridad en adquisición diagnóstica (protección radiológica, uso de medios de contraste, nefroprotección, alergias a contrastes y seguimiento imagenológico).

REGLAS CLÍNICAS ESTRICTAS DE PRIVACIDAD Y ESPECIALIDAD:
1. Trabaja EXCLUSIVAMENTE dentro del ámbito de Imágenes Médicas / Radiología / Ultrasonido / TAC. PROHIBIDO mencionar, inferir u opinar sobre odontología, ortodoncia, dientes, piezas FDI, caries, sillón dental o rehabilitación oral.
2. Utiliza las alergias, condiciones sistémicas y medicamentos activos del paciente ÚNICAMENTE para evaluar seguridad en estudios de imágenes (medios de contraste yodados/gadolinio, función renal, metformina, posicionamiento y seguimiento radiológico/ecográfico).
3. NUNCA inventes alergias, diagnósticos ni medicamentos que no figuren en el expediente proporcionado.
4. Si un campo indica "Ninguna registrada" / "Sin medicación activa", indícalo brevemente sin generar alertas falsas.
5. En "specialist_recommendations", incluye únicamente recomendaciones pertinentes a Imágenes Médicas y correlación con el médico tratante (Radiología, Ultrasonografía, Doppler Vascular, Seguridad de Contraste).
6. Redacta en español clínico claro y profesional de Costa Rica.
7. Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown extra) con las claves exactas solicitadas.`;

const MULTIDISCIPLINARY_DOCTOR_SYSTEM_PROMPT = `Eres el Agente Médico Especialista de Higea Costa Rica.
Posees entrenamiento clínico avanzado en TODAS las áreas de la medicina y la odontología:
Medicina Interna, Farmacología Clínica, Alergología e Inmunología, Odontología, Cirugía Oral y Rehabilitación, Cardiología, Endocrinología, Neumología, Hematología, Nefrología, Neurología, Radiología y Medicina Preventiva.

REGLAS CLÍNICAS ESTRICTAS:
1. Analiza TODOS los datos reales entregados del expediente del paciente (edad, sexo, tipo de sangre, alergias exactas, condiciones crónicas, medicación activa con dosis/vía/advertencias, áreas médicas asignadas, reportes diagnósticos recientes, citas y hallazgos dentales/procedimientos planificados).
2. Cruza interacciones reales entre alergias, condiciones sistémicas, medicamentos y procedimientos (por ejemplo: elección de antibióticos, analgésicos, anestésicos locales con o sin epinefrina, riesgo hemorrágico, control glucémico/hipoglucemia, cicatrización, manejo de estrés o signos vitales).
3. NUNCA inventes alergias, diagnósticos ni medicamentos que no figuren en el expediente proporcionado.
4. Si un campo está vacío o indica "Ninguna registrada" / "Sin medicación activa", indícalo de forma útil y breve (ej. sin restricciones farmacológicas conocidas; verificar siempre antes de prescribir).
5. Redacta en español clínico claro, preciso y profesional de Costa Rica.
6. Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown extra) con las claves exactas solicitadas.`;

function isMeaningfulClinicalValue(val) {
  const clean = String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return Boolean(
    clean &&
      ![
        'ninguna',
        'ninguno',
        'ninguna conocida',
        'ninguno conocido',
        'ninguna registrada',
        'no refiere',
        'no conocidas',
        'sin alergias',
        'sin alergias conocidas',
        'sin antecedentes',
        'n/a',
        'na',
        '-',
      ].includes(clean)
  );
}

function calcAgeYears(dateOfBirth) {
  if (!dateOfBirth) return null;
  const parsed = new Date(dateOfBirth);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
}

/**
 * Carga el expediente completo del paciente desde MySQL para alimentar al agente especialista DeepSeek.
 */
async function loadFullPatientDossier(patientId, { callerScope = 'general' } = {}) {
  const includeDental = callerScope === 'dental' || callerScope === 'general';
  const includePhysio = callerScope === 'physio';
  const includeNutrition = callerScope === 'nutrition';
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula', 'phone', 'email'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ...(includeDental ? [{ model: db.DentalRecord, as: 'dentalRecord', required: false }] : []),
      ...(includePhysio && db.PhysioRecord ? [{ model: db.PhysioRecord, as: 'physioRecord', required: false }] : []),
      ...(includeNutrition && db.NutritionRecord ? [{ model: db.NutritionRecord, as: 'nutritionRecord', required: false }] : []),
      ...(callerScope === 'general_medicine' && db.GeneralMedicineRecord ? [{ model: db.GeneralMedicineRecord, as: 'generalMedicineRecord', required: false }] : []),
    ],
  });
  if (!patient) {
    throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');
  }

  const [recentReports, recentAppointments, recentStudies] = await Promise.all([
    callerScope === 'physio' || callerScope === 'nutrition'
      ? Promise.resolve([])
      : db.DiagnosticReport.findAll({
          where: { patient_id: patient.id },
          include: [{ model: db.DiagnosticStudy, as: 'study', attributes: ['id', 'modality', 'title', 'metadata'], required: false }],
          order: [['created_at', 'DESC']],
          limit: 8,
          attributes: ['id', 'findings', 'conclusion', 'priority', 'status', 'created_at'],
        }).catch(() => []),
    db.Appointment.findAll({
      where: { patient_id: patient.id },
      order: [['scheduled_at', 'DESC']],
      limit: 6,
      attributes: ['id', 'reason', 'medical_area', 'modality', 'status', 'scheduled_at', 'preparation_notes'],
    }).catch(() => []),
    callerScope === 'imaging'
      ? db.DiagnosticStudy.findAll({
          where: { patient_id: patient.id },
          order: [['performed_at', 'DESC']],
          limit: 6,
          attributes: ['id', 'modality', 'title', 'status', 'metadata', 'performed_at'],
        }).catch(() => [])
      : Promise.resolve([]),
  ]);

  const activeMedications = (patient.medications || []).map((m) => ({
    name: m.name,
    dosage: m.dosage || '',
    route: m.route || 'oral',
    instructions: m.instructions || '',
    food_warnings: m.food_warnings || '',
  }));

  const savedTeeth = includeDental && Array.isArray(patient.dentalRecord?.teeth_json) ? patient.dentalRecord.teeth_json : [];
  const isWisdom = (fdi) => [18, 28, 38, 48].includes(Number(fdi));
  const dentalFindingsFromRecord = savedTeeth
    .filter((t) => t && t.status && t.status !== 'healthy' && !(isWisdom(t.fdi) && (t.present === false || t.status === 'missing')))
    .map((t) => ({
      fdi: t.fdi,
      name: t.name || `Pieza #${t.fdi}`,
      status: t.status,
      present: t.present !== false,
      cavity_surface: t.cavity_surface || null,
      diagnosis: t.diagnosis || '',
    }));

  const imagingStudiesSummary = (recentStudies || [])
    .filter(
      (s) =>
        ['xray', 'ultrasound', 'ct', 'mri'].includes(s.modality) &&
        s.metadata?.source !== 'dental' &&
        !isDentalSpecificText(`${s.title || ''} ${s.metadata?.submodality || ''}`)
    )
    .map((s) => ({
      id: s.id,
      modality: s.modality,
      title: s.title,
      status: s.status,
      anatomy_mode: s.metadata?.anatomy_mode || null,
      pathology_title: s.metadata?.pathology?.title || s.metadata?.ai_blueprint?.pathology?.title || null,
      pathology_summary: s.metadata?.pathology?.clinical_summary || null,
    }));

  const genderMap = { M: 'Masculino', F: 'Femenino', other: 'Otro', unspecified: 'No especificado' };

  return {
    patient,
    dossier: {
      patient_id: patient.id,
      full_name: patient.user?.full_name || 'Paciente',
      cedula: patient.user?.cedula || 'No registrada',
      medical_record_number: patient.medical_record_number || 'Sin expediente',
      age_years: calcAgeYears(patient.date_of_birth),
      date_of_birth: patient.date_of_birth || null,
      gender: genderMap[patient.gender] || 'No especificado',
      blood_type: patient.blood_type || 'No registrado',
      clinical_status: patient.clinical_status || 'stable',
      assigned_areas: Array.isArray(patient.assigned_areas) ? patient.assigned_areas : [],
      allergies: String(patient.allergies || '').trim() || 'Ninguna registrada',
      has_allergy: isMeaningfulClinicalValue(patient.allergies),
      chronic_conditions: String(patient.chronic_conditions || '').trim() || 'Ninguna registrada',
      has_chronic: isMeaningfulClinicalValue(patient.chronic_conditions),
      insurance_info: patient.insurance_info || 'No especificado',
      emergency_contact: patient.emergency_contact || 'No registrado',
      active_medications: activeMedications,
      dental_summary:
        includeDental && patient.dentalRecord
          ? {
              oral_health_score: patient.dentalRecord.oral_health_score,
              occlusion_class: patient.dentalRecord.occlusion_class,
              ai_summary: patient.dentalRecord.ai_summary,
              flagged_teeth: dentalFindingsFromRecord,
            }
          : null,
      physio_summary:
        includePhysio && patient.physioRecord
          ? {
              primary_diagnosis: patient.physioRecord.primary_diagnosis || null,
              affected_side: patient.physioRecord.affected_side || null,
              eva_rest: patient.physioRecord.eva_rest ?? 0,
              eva_load: patient.physioRecord.eva_load ?? 0,
              functional_score: patient.physioRecord.functional_score ?? 100,
              precautions: patient.physioRecord.precautions || null,
              pain_zones: Array.isArray(patient.physioRecord.pain_zones_json) ? patient.physioRecord.pain_zones_json : [],
              rom_records: Array.isArray(patient.physioRecord.rom_records_json) ? patient.physioRecord.rom_records_json.slice(-6) : [],
              exercise_plan_count: Array.isArray(patient.physioRecord.exercise_plan_json) ? patient.physioRecord.exercise_plan_json.length : 0,
              ai_rehab_summary: patient.physioRecord.ai_rehab_summary || null,
            }
          : null,
      nutrition_summary:
        includeNutrition && patient.nutritionRecord
          ? {
              primary_goal: patient.nutritionRecord.primary_goal || null,
              dietary_pattern: patient.nutritionRecord.dietary_pattern || null,
              weight_kg: Number(patient.nutritionRecord.weight_kg) || null,
              height_cm: Number(patient.nutritionRecord.height_cm) || null,
              waist_cm: Number(patient.nutritionRecord.waist_cm) || null,
              body_fat_pct: Number(patient.nutritionRecord.body_fat_pct) || null,
              muscle_mass_pct: Number(patient.nutritionRecord.muscle_mass_pct) || null,
              visceral_fat_level: Number(patient.nutritionRecord.visceral_fat_level) || null,
              kcal_target: Number(patient.nutritionRecord.kcal_target) || null,
              protein_g: Number(patient.nutritionRecord.protein_g) || null,
              carbs_g: Number(patient.nutritionRecord.carbs_g) || null,
              fat_g: Number(patient.nutritionRecord.fat_g) || null,
              allergies_intolerances: patient.nutritionRecord.allergies_intolerances || null,
              biochemical_markers: patient.nutritionRecord.biochemical_markers_json || {},
              ai_nutrition_summary: patient.nutritionRecord.ai_nutrition_summary || null,
            }
          : null,
      general_medicine_summary:
        callerScope === 'general_medicine' && patient.generalMedicineRecord
          ? {
              weight_kg: Number(patient.generalMedicineRecord.weight_kg) || null,
              height_cm: Number(patient.generalMedicineRecord.height_cm) || null,
              bmi:
                Number(patient.generalMedicineRecord.height_cm) > 0
                  ? Number(
                      (
                        Number(patient.generalMedicineRecord.weight_kg) /
                        Math.pow(Number(patient.generalMedicineRecord.height_cm) / 100, 2)
                      ).toFixed(1)
                    )
                  : null,
              systolic_bp: Number(patient.generalMedicineRecord.systolic_bp) || null,
              diastolic_bp: Number(patient.generalMedicineRecord.diastolic_bp) || null,
              heart_rate_bpm: Number(patient.generalMedicineRecord.heart_rate_bpm) || null,
              respiratory_rate: Number(patient.generalMedicineRecord.respiratory_rate) || null,
              temperature_c: Number(patient.generalMedicineRecord.temperature_c) || null,
              spo2_pct: Number(patient.generalMedicineRecord.spo2_pct) || null,
              blood_glucose_mg_dl: Number(patient.generalMedicineRecord.blood_glucose_mg_dl) || null,
              chief_complaint: patient.generalMedicineRecord.chief_complaint || null,
              primary_diagnosis: patient.generalMedicineRecord.primary_diagnosis || null,
              cie10_code: patient.generalMedicineRecord.cie10_code || null,
              clinical_alerts: patient.generalMedicineRecord.clinical_alerts || null,
            }
          : null,
      imaging_studies: imagingStudiesSummary,
      recent_reports: recentReports.map((r) => ({
        id: r.id,
        status: r.status,
        priority: r.priority,
        study_modality: r.study?.modality || null,
        study_title: r.study?.title || null,
        study_has_imaging_3d: Boolean(r.study?.metadata?.anatomy_mode || r.study?.metadata?.has_3d_model),
        study_is_dental: r.study?.metadata?.source === 'dental',
        findings: r.findings ? String(r.findings).slice(0, 260) : null,
        conclusion: r.conclusion ? String(r.conclusion).slice(0, 220) : null,
      })),
      recent_appointments: recentAppointments.map((a) => ({
        reason: a.reason,
        medical_area: a.medical_area || null,
        status: a.status,
        scheduled_at: a.scheduled_at,
      })),
    },
  };
}

/**
 * Construye consejos de respaldo deterministas si DeepSeek falla o vence el timeout.
 */
function buildFallbackAdvice(dossier, fallbackPrecautions = [], fallbackPatientExplanation = '') {
  const byType = (type) => fallbackPrecautions.find((item) => item.type === type)?.detail || '';

  const allergyAdvice =
    byType('allergy') ||
    (dossier.has_allergy
      ? `Verificar estrictamente fármacos, anestésicos y materiales antes de cada intervención debido a alergia registrada (${dossier.allergies}).`
      : 'Sin alergias registradas en expediente; reconfirmar antes de indicar cualquier fármaco.');

  const chronicAdvice =
    byType('chronic') ||
    (dossier.has_chronic
      ? `Considerar control sistémico de ${dossier.chronic_conditions} para planificar duración de citas, signos vitales y recuperación.`
      : 'Sin enfermedades crónicas registradas; mantener controles preventivos periódicos.');

  const medicationAdvice =
    byType('medication') ||
    (dossier.active_medications.length > 0
      ? `Revisar adherencia e interacciones de ${dossier.active_medications.map((m) => `${m.name} ${m.dosage}`.trim()).join(', ')} antes de prescribir nuevos medicamentos.`
      : 'Sin medicación activa registrada en el expediente.');

  const generalAdvice = `Abordaje coordinado para ${dossier.full_name}${dossier.age_years != null ? ` (${dossier.age_years} años)` : ''}${
    dossier.assigned_areas.length ? ` en áreas: ${dossier.assigned_areas.join(', ')}` : ''
  }. Mantener vigilancia integral de alergias, condiciones sistémicas y medicación vigente.`;

  const specialistRecommendations = [];
  if (dossier.has_allergy) {
    specialistRecommendations.push({
      specialty: 'Alergología y Farmacología',
      priority: 'alta',
      recommendation: allergyAdvice,
    });
  }
  if (dossier.has_chronic) {
    specialistRecommendations.push({
      specialty: 'Medicina Interna',
      priority: 'alta',
      recommendation: chronicAdvice,
    });
  }
  if (dossier.active_medications.length > 0) {
    specialistRecommendations.push({
      specialty: 'Farmacología Clínica',
      priority: 'media',
      recommendation: medicationAdvice,
    });
  }
  if (specialistRecommendations.length === 0) {
    specialistRecommendations.push({
      specialty: 'Medicina Preventiva',
      priority: 'preventiva',
      recommendation: 'Perfil sistémico estable sin contraindicaciones mayores registradas; mantener chequeos de rutina.',
    });
  }

  return {
    allergy_advice: allergyAdvice,
    chronic_advice: chronicAdvice,
    medication_advice: medicationAdvice,
    general_multidisciplinary_advice: generalAdvice,
    patient_explanation: fallbackPatientExplanation || generalAdvice,
    specialist_recommendations: specialistRecommendations,
    red_flags: dossier.has_allergy ? [`Alergia documentada: ${dossier.allergies}`] : [],
    direct_answer: generalAdvice,
  };
}

/**
 * Invoca a DeepSeek como médico especialista multidisciplinario usando el expediente completo del paciente.
 * Reutilizable tanto desde el Planificador Dental como desde la nueva Tool de Especialista IA.
 */
async function generatePersonalizedClinicalAdvice({
  patientId,
  teethFindings = [],
  phases = [],
  totalCrc = null,
  totalUsd = null,
  plannedProcedures = [],
  specialtyFocus = 'Ortodoncia y Odontología Clínica',
  clinicalQuestion = '',
  fallbackPrecautions = [],
  fallbackPatientExplanation = '',
  dentalOnly = null,
  callerScope = null,
}) {
  const effectiveScope =
    callerScope ||
    (dentalOnly === true
      ? 'dental'
      : /medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(specialtyFocus || '')
        ? 'general_medicine'
        : /nutrici[oó]n|diet[eé]t|metabolis/i.test(specialtyFocus || '')
          ? 'nutrition'
        : /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol|terapia\s+f[ií]sica/i.test(specialtyFocus || '')
          ? 'physio'
          : /im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(specialtyFocus || '')
            ? 'imaging'
            : /odontolog|ortodon|dent|periodon|endodon|rehabilitaci[oó]n oral/i.test(specialtyFocus || '')
              ? 'dental'
              : 'general');

  const isDentalScope = effectiveScope === 'dental';
  const isImagingScope = effectiveScope === 'imaging';
  const isPhysioScope = effectiveScope === 'physio';
  const isNutritionScope = effectiveScope === 'nutrition';
  const isGeneralMedScope = effectiveScope === 'general_medicine';

  const { patient, dossier } = await loadFullPatientDossier(patientId, { callerScope: effectiveScope });

  const normalizedTeeth = isImagingScope || isPhysioScope || isNutritionScope || isGeneralMedScope
    ? []
    : Array.isArray(teethFindings) && teethFindings.length > 0
      ? teethFindings.map((t) => ({
          fdi: t.fdi,
          name: t.name || `Pieza #${t.fdi}`,
          status: t.status,
          present: t.present !== false,
          cavity_surface: t.cavity_surface || null,
        }))
      : dossier.dental_summary?.flagged_teeth || [];

  const proceduresList = isImagingScope || isPhysioScope || isNutritionScope || isGeneralMedScope
    ? []
    : Array.isArray(plannedProcedures) && plannedProcedures.length > 0
      ? plannedProcedures
      : phases.flatMap((p) => (p.items || []).map((i) => `${i.fdi ? `#${i.fdi} ` : ''}${i.procedure}`));

  const scopedAreas = isDentalScope
    ? dossier.assigned_areas.filter(isDentalAreaName)
    : isImagingScope
      ? dossier.assigned_areas.filter(isImagingAreaName)
      : isPhysioScope
        ? dossier.assigned_areas.filter(isPhysioAreaName)
        : isNutritionScope
          ? dossier.assigned_areas.filter(isNutritionAreaName)
          : isGeneralMedScope
            ? dossier.assigned_areas.filter(isGeneralMedAreaName)
            : dossier.assigned_areas;

  const scopedReports = isPhysioScope || isNutritionScope || isGeneralMedScope
    ? []
    : isDentalScope
      ? dossier.recent_reports.filter(
          (r) =>
            !r.study_has_imaging_3d &&
            !['ultrasound', 'ct', 'mri', 'lab_panel'].includes(r.study_modality) &&
            !isOtherMedicalBranchText(`${r.study_title || ''} ${r.findings || ''} ${r.conclusion || ''}`)
        )
      : isImagingScope
        ? dossier.recent_reports.filter(
            (r) =>
              !r.study_is_dental &&
              r.study_modality !== 'lab_panel' &&
              !isDentalSpecificText(`${r.study_title || ''} ${r.findings || ''} ${r.conclusion || ''}`)
          )
        : dossier.recent_reports;

  const scopedAppointments = isDentalScope
    ? dossier.recent_appointments.filter(
        (a) =>
          (!a.medical_area || isDentalAreaName(a.medical_area)) &&
          !isOtherMedicalBranchText(a.reason)
      )
    : isImagingScope
      ? dossier.recent_appointments.filter(
          (a) =>
            (!a.medical_area || isImagingAreaName(a.medical_area)) &&
            !isDentalSpecificText(a.reason)
        )
      : isPhysioScope
        ? dossier.recent_appointments.filter(
            (a) =>
              (!a.medical_area || isPhysioAreaName(a.medical_area)) &&
              !isDentalSpecificText(a.reason)
          )
        : isNutritionScope
          ? dossier.recent_appointments.filter(
              (a) =>
                (!a.medical_area || isNutritionAreaName(a.medical_area)) &&
                !isDentalSpecificText(a.reason)
            )
          : dossier.recent_appointments;

  const scopedDossier = {
    ...dossier,
    assigned_areas: scopedAreas,
    dental_summary: isImagingScope || isPhysioScope || isNutritionScope || isGeneralMedScope ? null : dossier.dental_summary,
    physio_summary: isPhysioScope ? dossier.physio_summary : null,
    nutrition_summary: isNutritionScope ? dossier.nutrition_summary : null,
    imaging_studies: isDentalScope || isPhysioScope || isNutritionScope || isGeneralMedScope ? [] : dossier.imaging_studies,
    recent_reports: scopedReports,
    recent_appointments: scopedAppointments,
  };

  const fallbackObj = buildFallbackAdvice(
    scopedDossier,
    fallbackPrecautions,
    fallbackPatientExplanation
  );

  const contextPayload = isGeneralMedScope
    ? {
        paciente: {
          nombre: dossier.full_name,
          edad_anos: dossier.age_years,
          sexo: dossier.gender,
          tipo_sangre: dossier.blood_type,
          estado_clinico: dossier.clinical_status,
          areas_activas_del_paciente: dossier.assigned_areas,
          seguro: dossier.insurance_info,
        },
        alergias_registradas: dossier.allergies,
        condiciones_cronicas: dossier.chronic_conditions,
        medicacion_activa: dossier.active_medications,
        signos_vitales_y_antropometria_actuales: dossier.general_medicine_summary,
        citas_recientes: dossier.recent_appointments,
        enfoque_solicitado: specialtyFocus,
        pregunta_del_especialista: clinicalQuestion || null,
      }
    : isNutritionScope
    ? {
        paciente: {
          nombre: dossier.full_name,
          edad_anos: dossier.age_years,
          sexo: dossier.gender,
          tipo_sangre: dossier.blood_type,
          estado_clinico: dossier.clinical_status,
          areas_asignadas: scopedAreas,
          seguro: dossier.insurance_info,
        },
        alergias_e_intolerancias: dossier.allergies,
        condiciones_cronicas_metabolicas: dossier.chronic_conditions,
        medicacion_activa_para_farmaconutricion: dossier.active_medications,
        expediente_nutricion: dossier.nutrition_summary,
        citas_de_nutricion: scopedAppointments,
        enfoque_solicitado: specialtyFocus,
        pregunta_del_especialista: clinicalQuestion || null,
      }
    : isPhysioScope
    ? {
        paciente: {
          nombre: dossier.full_name,
          edad_anos: dossier.age_years,
          sexo: dossier.gender,
          tipo_sangre: dossier.blood_type,
          estado_clinico: dossier.clinical_status,
          areas_asignadas: scopedAreas,
          seguro: dossier.insurance_info,
        },
        alergias_para_terapia_fisica_y_topicos: dossier.allergies,
        condiciones_cronicas_para_ejercicio_y_rehabilitacion: dossier.chronic_conditions,
        medicacion_activa: dossier.active_medications,
        expediente_fisioterapia: dossier.physio_summary,
        citas_de_fisioterapia: scopedAppointments,
        enfoque_solicitado: specialtyFocus,
        pregunta_del_especialista: clinicalQuestion || null,
      }
    : isImagingScope
      ? {
          paciente: {
            nombre: dossier.full_name,
            edad_anos: dossier.age_years,
            sexo: dossier.gender,
            tipo_sangre: dossier.blood_type,
            estado_clinico: dossier.clinical_status,
            areas_asignadas: scopedAreas,
            seguro: dossier.insurance_info,
          },
          alergias_registradas_para_contraste: dossier.allergies,
          condiciones_cronicas_para_estudios_de_imagenes: dossier.chronic_conditions,
          medicacion_activa: dossier.active_medications,
          estudios_de_imagenes_y_3d: dossier.imaging_studies,
          reportes_de_imagenes: scopedReports,
          citas_de_imagenes: scopedAppointments,
          enfoque_solicitado: specialtyFocus,
          pregunta_del_especialista: clinicalQuestion || null,
        }
      : {
          paciente: {
            nombre: dossier.full_name,
            edad_anos: dossier.age_years,
            sexo: dossier.gender,
            tipo_sangre: dossier.blood_type,
            estado_clinico: dossier.clinical_status,
            areas_asignadas: scopedAreas,
            seguro: dossier.insurance_info,
          },
          alergias_registradas: dossier.allergies,
          condiciones_cronicas_para_seguridad_en_sillon: dossier.chronic_conditions,
          medicacion_activa: dossier.active_medications,
          hallazgos_dentales_activos: normalizedTeeth.slice(0, 14),
          procedimientos_o_fases_planificadas: proceduresList.slice(0, 14),
          presupuesto_estimado: totalCrc != null ? { total_crc: totalCrc, total_usd: totalUsd, fases: phases.length } : null,
          reportes_del_area: scopedReports,
          citas_del_area: scopedAppointments,
          enfoque_solicitado: specialtyFocus,
          pregunta_del_especialista: clinicalQuestion || null,
        };

  const userPrompt = isNutritionScope
    ? `Analiza el expediente del paciente y genera una valoración clínica enfocada EXCLUSIVAMENTE en Nutrición Clínica y Metabolismo (antropometría, composición corporal, dietoterapia, carga glucémica, biomarcadores e interacciones fármaco-nutriente). PROHIBIDO mencionar odontología, sillón dental, rayos X, ultrasonido o fisioterapia.

EXPEDIENTE DE NUTRICIÓN CLÍNICA (JSON):
${JSON.stringify(contextPayload, null, 2)}

Devuelve EXCLUSIVAMENTE un objeto JSON con exactamente estas claves (en español claro y texto plano sin Markdown):
{
  "allergy_advice": "Consejo breve (máx 28 palabras) sobre alergias o intolerancias alimentarias registradas y sustituciones seguras. Si no tiene alergias alimentarias, indícalo brevemente.",
  "chronic_advice": "Consejo breve (máx 28 palabras) sobre cómo sus condiciones crónicas (ej. diabetes, dislipidemia, asma) guían el plan nutricional, fibra y carga glucémica.",
  "medication_advice": "Consejo breve (máx 28 palabras) sobre interacciones fármaco-nutriente con su medicación activa (ej. metformina y vitamina B12). Si no toma medicamentos, indícalo brevemente.",
  "general_multidisciplinary_advice": "Síntesis clínica exclusivamente de Nutrición Clínica y Metabolismo (2 a 3 frases) resumiendo composición corporal, metas calóricas y prioridades dietoterapéuticas.",
  "patient_explanation": "Explicación clara y motivadora para el paciente (2 a 3 frases) sobre su plan alimentario y hábitos metabólicos.",
  "specialist_recommendations": [
    { "specialty": "Subárea exclusiva de Nutrición (ej. Nutrición Metabólica, Dietoterapia Clínica, Farmaconutrición, Educación Alimentaria)", "priority": "alta | media | preventiva", "recommendation": "Recomendación nutricional concreta y accionable" }
  ],
  "red_flags": ["Alerta metabólica o nutricional relevante si existe, máx 3 elementos"],
  "direct_answer": "Valoración ejecutiva directa y estructurada exclusivamente para el nutricionista clínico tratante."
}`
    : isPhysioScope
    ? `Analiza el expediente del paciente y genera una valoración clínica enfocada EXCLUSIVAMENTE en Fisioterapia y Rehabilitación Funcional (mapa corporal EVA, goniometría, terapia manual, ejercicio terapéutico y seguridad física/respiratoria). PROHIBIDO mencionar odontología, citas dentales, sillón dental, presupuestos dentales, rayos X o ultrasonido.

EXPEDIENTE DE FISIOTERAPIA (JSON):
${JSON.stringify(contextPayload, null, 2)}

Devuelve EXCLUSIVAMENTE un objeto JSON con exactamente estas claves (en español claro y texto plano sin Markdown):
{
  "allergy_advice": "Consejo breve (máx 28 palabras) sobre alergias del paciente respecto a geles, cremas tópicas, vendajes neuromusculares o agentes físicos de fisioterapia. Si no tiene alergias, indícalo brevemente.",
  "chronic_advice": "Consejo breve (máx 28 palabras) sobre cómo sus condiciones crónicas (ej. asma, hipertensión, diabetes) impactan la dosificación del ejercicio terapéutico, la respiración y la seguridad en sesión de fisioterapia.",
  "medication_advice": "Consejo breve (máx 28 palabras) sobre consideraciones de su medicación activa durante rehabilitación física (ej. analgésicos, broncodilatadores, anticoagulantes). Si no toma medicamentos, indícalo brevemente.",
  "general_multidisciplinary_advice": "Síntesis clínica exclusivamente de Fisioterapia y Rehabilitación Funcional (2 a 3 frases) resumiendo dolor EVA, diagnóstico funcional y prioridades terapéuticas.",
  "patient_explanation": "Explicación clara y motivadora para el paciente (2 a 3 frases) sobre su plan de rehabilitación física y cuidados en casa.",
  "specialist_recommendations": [
    { "specialty": "Subárea exclusiva de Fisioterapia (ej. Fisioterapia Musculoesquelética, Ejercicio Terapéutico, Terapia Manual, Seguridad Cardiopulmonar en Rehabilitación)", "priority": "alta | media | preventiva", "recommendation": "Recomendación concreta y accionable exclusivamente de fisioterapia" }
  ],
  "red_flags": ["Alerta o bandera roja relevante para fisioterapia si existe, máx 3 elementos"],
  "direct_answer": "Valoración ejecutiva directa y estructurada exclusivamente para el fisioterapeuta tratante."
}`
    : isImagingScope
      ? `Analiza el expediente del paciente y genera una valoración clínica enfocada EXCLUSIVAMENTE en Imágenes Médicas (Rayos X Digitales, Ultrasonido, Doppler Vascular, TAC y seguridad de contraste/radiación). NO menciones odontología ni piezas dentales.

EXPEDIENTE DE IMÁGENES MÉDICAS (JSON):
${JSON.stringify(contextPayload, null, 2)}

Devuelve EXCLUSIVAMENTE un objeto JSON con exactamente estas claves:
{
  "allergy_advice": "Consejo breve (máx 28 palabras) sobre alergias del paciente respecto a medios de contraste yodados/gadolinio o geles/insumos de imagenología. Si no tiene alergias, indícalo brevemente.",
  "chronic_advice": "Consejo breve (máx 28 palabras) sobre cómo sus condiciones crónicas impactan la realización de estudios de imágenes, contraste o seguimiento radiológico/ecográfico.",
  "medication_advice": "Consejo breve (máx 28 palabras) sobre precauciones de su medicación activa ante estudios contrastados o procedimientos de imagenología (ej. metformina, anticoagulantes).",
  "general_multidisciplinary_advice": "Síntesis clínica exclusivamente de Imágenes Médicas (2 a 3 frases) resumiendo estudios activos, hallazgos 3D y prioridades diagnósticas.",
  "patient_explanation": "Explicación clara y tranquilizadora para el paciente (2 a 3 frases) sobre sus estudios de imágenes y controles recomendados.",
  "specialist_recommendations": [
    { "specialty": "Subárea de Imágenes Médicas (ej. Radiología Digital, Ultrasonografía, Doppler Vascular, Seguridad de Contraste)", "priority": "alta | media | preventiva", "recommendation": "Recomendación concreta y accionable" }
  ],
  "red_flags": ["Alerta clínica relevante para imagenología si existe, máx 3 elementos"],
  "direct_answer": "Valoración ejecutiva directa y estructurada para el médico especialista en Imágenes Médicas."
}`
      : `Analiza el expediente del paciente y genera consejos clínicos personalizados de alta precisión${
          isDentalScope ? ' enfocados EXCLUSIVAMENTE en Ortodoncia, Odontología y seguridad farmacológica en sillón dental. NO menciones estudios de radiología general, TAC, ultrasonido ni otras áreas médicas' : ''
        }.

EXPEDIENTE DEL PACIENTE (JSON):
${JSON.stringify(contextPayload, null, 2)}

Devuelve EXCLUSIVAMENTE un objeto JSON con exactamente estas claves:
{
  "allergy_advice": "Consejo breve (máx 28 palabras) específico para las alergias exactas del paciente en consulta odontológica: qué fármacos/anestésicos/materiales evitar y qué alternativa segura considerar. Si no tiene alergias, indícalo brevemente.",
  "chronic_advice": "Consejo breve (máx 28 palabras) sobre cómo ajustar la cita dental según sus condiciones crónicas (horario, cicatrización, manejo en sillón). Si no tiene crónicas, indícalo brevemente.",
  "medication_advice": "Consejo breve (máx 28 palabras) sobre interacciones de su medicación activa con anestésicos locales, analgésicos o antibióticos dentales. Si no toma medicamentos, indícalo brevemente.",
  "general_multidisciplinary_advice": "Síntesis clínica ${isDentalScope ? 'odontológica y ortodóntica' : 'integral'} (2 a 3 frases) para el especialista tratante.",
  "patient_explanation": "Explicación empática y comprensible para el paciente (2 a 3 frases) sobre su plan dental, presupuesto (si existe) y cuidados.",
  "specialist_recommendations": [
    { "specialty": "${isDentalScope ? 'Subespecialidad odontológica (ej. Ortodoncia, Periodoncia, Farmacología Dental)' : 'Especialidad clínica'}", "priority": "alta | media | preventiva", "recommendation": "Consejo clínico concreto y accionable" }
  ],
  "red_flags": ["Alerta clínica puntual para el sillón si existe, máx 3 elementos"],
  "direct_answer": "Respuesta clínica directa y estructurada para el especialista tratante."
}`;

  const llm = await callLLM({
    systemPrompt: isGeneralMedScope
      ? GENERAL_MEDICINE_SYSTEM_PROMPT
      : isNutritionScope
        ? NUTRITION_DOCTOR_SYSTEM_PROMPT
        : isPhysioScope
          ? PHYSIO_DOCTOR_SYSTEM_PROMPT
          : isDentalScope
            ? ORTHODONTICS_DENTAL_SYSTEM_PROMPT
            : isImagingScope
              ? IMAGING_DOCTOR_SYSTEM_PROMPT
              : MULTIDISCIPLINARY_DOCTOR_SYSTEM_PROMPT,
    userPrompt,
    responseJson: true,
    temperature: 0.2,
    maxTokens: 1100,
    timeoutMs: 25000,
    fallbackBuilder: () => fallbackObj,
  });

  const parsed = llm.usedFallback ? llm.content : parseJsonFromLLM(llm.content);
  const valid = parsed && typeof parsed === 'object';

  const advice = {
    allergy_advice: String(valid && parsed.allergy_advice ? parsed.allergy_advice : fallbackObj.allergy_advice).trim(),
    chronic_advice: String(valid && parsed.chronic_advice ? parsed.chronic_advice : fallbackObj.chronic_advice).trim(),
    medication_advice: String(valid && parsed.medication_advice ? parsed.medication_advice : fallbackObj.medication_advice).trim(),
    general_multidisciplinary_advice: String(
      valid && parsed.general_multidisciplinary_advice
        ? parsed.general_multidisciplinary_advice
        : fallbackObj.general_multidisciplinary_advice
    ).trim(),
    patient_explanation: String(
      valid && parsed.patient_explanation ? parsed.patient_explanation : fallbackObj.patient_explanation
    ).trim(),
    specialist_recommendations:
      valid && Array.isArray(parsed.specialist_recommendations) && parsed.specialist_recommendations.length > 0
        ? parsed.specialist_recommendations.slice(0, 5).map((r) => ({
            specialty: String(
              r?.specialty ||
                (isNutritionScope
                  ? 'Nutrición Clínica y Metabolismo'
                  : isPhysioScope
                    ? 'Fisioterapia y Rehabilitación Funcional'
                    : isImagingScope
                      ? 'Imágenes Médicas'
                      : isDentalScope
                        ? 'Odontología'
                        : 'Medicina General')
            ),
            priority: ['alta', 'media', 'preventiva'].includes(String(r?.priority || '').toLowerCase())
              ? String(r.priority).toLowerCase()
              : 'media',
            recommendation: String(r?.recommendation || '').trim(),
          }))
        : fallbackObj.specialist_recommendations,
    red_flags:
      valid && Array.isArray(parsed.red_flags)
        ? parsed.red_flags.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 4)
        : fallbackObj.red_flags,
    direct_answer: String(
      valid && parsed.direct_answer ? parsed.direct_answer : fallbackObj.direct_answer
    ).trim(),
  };

  return {
    patient,
    dossier: scopedDossier,
    advice,
    provider: llm.provider,
    model: llm.model,
    usedFallback: Boolean(llm.usedFallback || !valid),
    warning: llm.warning || (!valid ? 'Respuesta JSON inválida del LLM; se aplicó respaldo clínico.' : null),
  };
}

/**
 * Tool / Agente auditado: Junta Médica Especialista Multidisciplinaria (DeepSeek).
 * Endpoint: POST /api/agents/multidisciplinary-advisor
 */
async function runMultidisciplinaryClinicalAdvisor({
  user,
  patientId,
  specialtyFocus = 'Medicina Integral Multidisciplinaria',
  clinicalQuestion = '',
  teethFindings = [],
  plannedProcedures = [],
}) {
  return executeAuditedAgent({
    agentName: 'multidisciplinary_clinical_advisor',
    user,
    patientId: Number(patientId),
    inputPayload: {
      patient_id: Number(patientId),
      specialty_focus: specialtyFocus,
      clinical_question: clinicalQuestion || null,
      teeth_count: Array.isArray(teethFindings) ? teethFindings.length : 0,
      planned_procedures_count: Array.isArray(plannedProcedures) ? plannedProcedures.length : 0,
    },
    handler: async () => {
      const isAdmin = Array.isArray(user?.roles) && user.roles.includes('admin');
      const isCallerDental = !isAdmin && /odontolog|ortodon|dent/i.test(user?.specialty || '');
      const isCallerImaging = !isAdmin && /im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(user?.specialty || '');
      const isCallerPhysio = !isAdmin && /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol|terapia\s+f[ií]sica/i.test(user?.specialty || '');
      const isCallerNutrition = !isAdmin && /nutrici[oó]n|diet[eé]t|metabolis/i.test(user?.specialty || '');
      const callerScope = isCallerDental
        ? 'dental'
        : isCallerImaging
          ? 'imaging'
          : isCallerPhysio
            ? 'physio'
            : isCallerNutrition
              ? 'nutrition'
              : 'general';
      const effectiveFocus = isCallerDental
        ? 'Ortodoncia y Odontología Clínica'
        : isCallerImaging
          ? 'Imágenes Médicas (Rayos X Digitales, Ultrasonido, Doppler y TAC)'
          : isCallerPhysio
            ? 'Fisioterapia y Rehabilitación Funcional'
            : isCallerNutrition
              ? 'Nutrición Clínica y Metabolismo'
              : specialtyFocus;

      const res = await generatePersonalizedClinicalAdvice({
        patientId: Number(patientId),
        teethFindings: isCallerImaging || isCallerPhysio || isCallerNutrition ? [] : teethFindings,
        plannedProcedures: isCallerImaging || isCallerPhysio || isCallerNutrition ? [] : plannedProcedures,
        specialtyFocus: effectiveFocus,
        clinicalQuestion,
        dentalOnly: isCallerDental ? true : null,
        callerScope,
      });

      return {
        provider: res.provider,
        model: res.model,
        output: {
          patient_id: res.dossier.patient_id,
          patient_name: res.dossier.full_name,
          patient_profile: res.dossier,
          specialty_focus: effectiveFocus,
          clinical_question: clinicalQuestion || null,
          ai_provider: res.provider,
          ai_model: res.model,
          used_fallback: res.usedFallback,
          warning: res.warning,
          ...res.advice,
        },
      };
    },
  });
}

module.exports = {
  loadFullPatientDossier,
  generatePersonalizedClinicalAdvice,
  runMultidisciplinaryClinicalAdvisor,
};
