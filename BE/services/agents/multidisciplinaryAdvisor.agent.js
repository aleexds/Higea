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
  return /tor[aá]cic|pulmon|n[oó]dulo|cardio|renal|hemograma|lip[ií]dic|metab[oó]lic|abdomen|cerebral|hep[aá]tic|gastro|tiroid|neumolog|nefrolog|ecograf[ií]a abdominal|radiograf[ií]a de t[oó]rax|contraste yodado/i.test(
    String(text || '')
  );
}

function isDentalAreaName(area) {
  return /ortodon|odont|periodon|endodon|maxilo|dental|rehabilitaci[oó]n oral/i.test(String(area || ''));
}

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
async function loadFullPatientDossier(patientId) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula', 'phone', 'email'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      { model: db.DentalRecord, as: 'dentalRecord', required: false },
    ],
  });
  if (!patient) {
    throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');
  }

  const [recentReports, recentAppointments] = await Promise.all([
    db.DiagnosticReport.findAll({
      where: { patient_id: patient.id },
      order: [['created_at', 'DESC']],
      limit: 5,
      attributes: ['id', 'findings', 'conclusion', 'priority', 'status', 'created_at'],
    }).catch(() => []),
    db.Appointment.findAll({
      where: { patient_id: patient.id },
      order: [['scheduled_at', 'DESC']],
      limit: 4,
      attributes: ['id', 'reason', 'modality', 'status', 'scheduled_at', 'preparation_notes'],
    }).catch(() => []),
  ]);

  const activeMedications = (patient.medications || []).map((m) => ({
    name: m.name,
    dosage: m.dosage || '',
    route: m.route || 'oral',
    instructions: m.instructions || '',
    food_warnings: m.food_warnings || '',
  }));

  const savedTeeth = Array.isArray(patient.dentalRecord?.teeth_json) ? patient.dentalRecord.teeth_json : [];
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
      dental_summary: patient.dentalRecord
        ? {
            oral_health_score: patient.dentalRecord.oral_health_score,
            occlusion_class: patient.dentalRecord.occlusion_class,
            ai_summary: patient.dentalRecord.ai_summary,
            flagged_teeth: dentalFindingsFromRecord,
          }
        : null,
      recent_reports: recentReports.map((r) => ({
        id: r.id,
        status: r.status,
        priority: r.priority,
        findings: r.findings ? String(r.findings).slice(0, 260) : null,
        conclusion: r.conclusion ? String(r.conclusion).slice(0, 220) : null,
      })),
      recent_appointments: recentAppointments.map((a) => ({
        reason: a.reason,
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
}) {
  const { patient, dossier } = await loadFullPatientDossier(patientId);
  const isDentalScope =
    dentalOnly !== null
      ? Boolean(dentalOnly)
      : /odontolog|ortodon|dent|periodon|endodon|rehabilitaci[oó]n oral/i.test(specialtyFocus || '');

  const normalizedTeeth =
    Array.isArray(teethFindings) && teethFindings.length > 0
      ? teethFindings.map((t) => ({
          fdi: t.fdi,
          name: t.name || `Pieza #${t.fdi}`,
          status: t.status,
          present: t.present !== false,
          cavity_surface: t.cavity_surface || null,
        }))
      : dossier.dental_summary?.flagged_teeth || [];

  const proceduresList =
    Array.isArray(plannedProcedures) && plannedProcedures.length > 0
      ? plannedProcedures
      : phases.flatMap((p) => (p.items || []).map((i) => `${i.fdi ? `#${i.fdi} ` : ''}${i.procedure}`));

  const scopedAreas = isDentalScope
    ? dossier.assigned_areas.filter(isDentalAreaName)
    : dossier.assigned_areas;

  const scopedReports = isDentalScope
    ? dossier.recent_reports.filter((r) => !isOtherMedicalBranchText(`${r.findings || ''} ${r.conclusion || ''}`))
    : dossier.recent_reports;

  const scopedAppointments = isDentalScope
    ? dossier.recent_appointments.filter((a) => !isOtherMedicalBranchText(a.reason))
    : dossier.recent_appointments;

  const fallbackObj = buildFallbackAdvice(
    { ...dossier, assigned_areas: scopedAreas },
    fallbackPrecautions,
    fallbackPatientExplanation
  );

  const contextPayload = {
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

  const userPrompt = `Analiza el expediente del paciente y genera consejos clínicos personalizados de alta precisión${
    isDentalScope ? ' enfocados EXCLUSIVAMENTE en Ortodoncia, Odontología y seguridad farmacológica en sillón dental' : ''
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
    systemPrompt: isDentalScope ? ORTHODONTICS_DENTAL_SYSTEM_PROMPT : MULTIDISCIPLINARY_DOCTOR_SYSTEM_PROMPT,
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
            specialty: String(r?.specialty || 'Medicina General'),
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
    dossier,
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
      const isCallerDental = /odontolog|ortodon|dent/i.test(user?.specialty || '');
      const res = await generatePersonalizedClinicalAdvice({
        patientId: Number(patientId),
        teethFindings,
        plannedProcedures,
        specialtyFocus: isCallerDental && !/odontolog|ortodon|dent/i.test(specialtyFocus || '')
          ? 'Ortodoncia y Odontología Clínica'
          : specialtyFocus,
        clinicalQuestion,
        dentalOnly: isCallerDental ? true : null,
      });

      return {
        provider: res.provider,
        model: res.model,
        output: {
          patient_id: res.dossier.patient_id,
          patient_name: res.dossier.full_name,
          patient_profile: res.dossier,
          specialty_focus: specialtyFocus,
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
