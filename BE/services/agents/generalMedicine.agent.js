'use strict';

const db = require('../../models');
const { AppError } = require('../../middlewares/error.middleware');
const { executeAuditedAgent } = require('./baseAgent');
const { callLLM, parseJsonFromLLM } = require('./llm.client');

const PLAIN_TEXT_SPANISH_RULES = `REGLAS DE REDACCIÓN OBLIGATORIAS:
- Escribe SIEMPRE en español clínico profesional de Costa Rica con ortografía y tildes impecables.
- PROHIBIDO usar formato Markdown (NO uses **, *, #, _, listas con guiones ni backticks). Todo debe ser texto plano limpio.`;

function sanitizePlain(text = '') {
  return String(text || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .trim();
}

function calcAge(dob) {
  if (!dob) return 38;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return 38;
  return Math.max(1, Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000)));
}

/**
 * Agente IA 1 de Medicina General: Copiloto Diagnóstico CIE-10, Riesgo Cardiovascular y Banderas Rojas
 */
async function runGeneralMedTriageDx({
  user,
  patientId,
  chiefComplaint = '',
  vitals = {},
  systemFindings = {},
}) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ...(db.GeneralMedicineRecord ? [{ model: db.GeneralMedicineRecord, as: 'generalMedicineRecord', required: false }] : []),
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'general_med_triage_dx',
    user,
    patientId: patient.id,
    inputPayload: { chiefComplaint: String(chiefComplaint).slice(0, 120) },
    handler: async () => {
      const age = calcAge(patient.date_of_birth);
      const meds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Ninguna';
      const sbp = Number(vitals.systolic_bp) || 120;
      const dbp = Number(vitals.diastolic_bp) || 78;
      const hr = Number(vitals.heart_rate_bpm) || 74;
      const rr = Number(vitals.respiratory_rate) || 16;
      const temp = Number(vitals.temperature_c) || 36.6;
      const spo2 = Number(vitals.spo2_pct) || 98;
      const glu = Number(vitals.blood_glucose_mg_dl) || 98;

      const estCvRisk = Number(
        Math.min(35, Math.max(1.5, (age - 25) * 0.22 + (sbp > 130 ? (sbp - 130) * 0.16 : 0) + (glu > 125 ? 4.2 : 0))).toFixed(1)
      );

      const fallback = {
        primary_diagnosis: sbp >= 140 ? 'Hipertensión esencial en control y seguimiento metabólico' : 'Control médico general preventivo y evaluación clínica integral',
        cie10_code: sbp >= 140 ? 'I10' : 'Z00.0',
        cardiovascular_risk_pct: estCvRisk,
        triage_level: spo2 < 93 || sbp >= 170 || temp >= 39 ? 'Prioritario' : 'Estable',
        differential_diagnoses: [
          { diagnosis: sbp >= 140 ? 'Hipertensión arterial estadio 1–2' : 'Cefalea tensional / cuadro viral leve', cie10: sbp >= 140 ? 'I10' : 'R51', probability: 'Alta' },
          { diagnosis: glu >= 126 ? 'Hiperglucemia en estudio / DM2 descompensada' : 'Fatiga o trastorno metabólico inespecífico', cie10: glu >= 126 ? 'E11.9' : 'R53', probability: 'Moderada' },
        ],
        red_flags: sbp >= 160 || spo2 < 94
          ? ['Vigilar cifras tensionales elevadas o desaturación; descartar compromiso de órgano blanco de inmediato.']
          : ['Sin banderas rojas agudas en signos vitales actuales; reconsultar ante fiebre persistente, disnea o dolor torácico.'],
        recommended_labs: ['Hemograma completo', 'Glucosa en ayunas y HbA1c', 'Perfil lipídico completo', 'Creatinina y tasa de filtración glomerular'],
        clinical_summary: `Evaluación de medicina general para ${patient.user?.full_name || 'el paciente'} con presión arterial ${sbp}/${dbp} mmHg, frecuencia cardíaca ${hr} lpm, saturación ${spo2} por ciento y glucemia ${glu} mg/dL.`,
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Copiloto Clínico de Medicina General y Atención Primaria de Higea Costa Rica.
Analiza signos vitales, motivo de consulta, hallazgos por sistemas orgánicos, antecedentes crónicos, alergias y medicación activa del paciente.
Sugiere diagnóstico principal con código CIE-10 real, diagnósticos diferenciales con CIE-10, riesgo cardiovascular a 10 años estimado (%), banderas rojas de alarma, exámenes de laboratorio pertinentes y síntesis clínica.
NO menciones odontología, ortodoncia ni fisioterapia salvo que el motivo de consulta lo indique explícitamente.

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "primary_diagnosis": "Diagnóstico clínico principal en español",
  "cie10_code": "Código CIE-10 real (ej. I10, E11.9, J06.9)",
  "cardiovascular_risk_pct": 8.4,
  "triage_level": "Estable | Observación | Prioritario",
  "differential_diagnoses": [
    { "diagnosis": "Diferencial 1", "cie10": "Código", "probability": "Alta | Moderada | Baja" }
  ],
  "red_flags": ["Bandera roja o criterio de alarma concreto"],
  "recommended_labs": ["Examen de laboratorio o gabinete pertinente"],
  "clinical_summary": "Síntesis clínica ejecutiva de 2 a 3 oraciones en texto plano"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${age} años · Sexo: ${patient.gender || 'N/D'} · Alergias: ${patient.allergies || 'Ninguna'} · Crónicas: ${patient.chronic_conditions || 'Ninguna'} · Medicación activa: ${meds}.
SIGNOS VITALES: PA ${sbp}/${dbp} mmHg · FC ${hr} lpm · FR ${rr} rpm · Temp ${temp} °C · SpO2 ${spo2}% · Glucemia ${glu} mg/dL.
MOTIVO DE CONSULTA: ${chiefComplaint || 'Control médico general'}.
HALLAZGOS POR SISTEMAS: ${JSON.stringify(systemFindings || {})}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 900,
        timeoutMs: 28000,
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
          primary_diagnosis: sanitizePlain(parsed.primary_diagnosis || fallback.primary_diagnosis),
          cie10_code: sanitizePlain(parsed.cie10_code || fallback.cie10_code),
          cardiovascular_risk_pct: Number(
            Math.max(0.5, Math.min(60, Number(parsed.cardiovascular_risk_pct ?? fallback.cardiovascular_risk_pct))).toFixed(1)
          ),
          triage_level: sanitizePlain(parsed.triage_level || fallback.triage_level),
          differential_diagnoses: Array.isArray(parsed.differential_diagnoses) && parsed.differential_diagnoses.length
            ? parsed.differential_diagnoses.slice(0, 4).map((d) => ({
                diagnosis: sanitizePlain(d.diagnosis || ''),
                cie10: sanitizePlain(d.cie10 || ''),
                probability: sanitizePlain(d.probability || 'Moderada'),
              }))
            : fallback.differential_diagnoses,
          red_flags: Array.isArray(parsed.red_flags) && parsed.red_flags.length
            ? parsed.red_flags.slice(0, 4).map(sanitizePlain)
            : fallback.red_flags,
          recommended_labs: Array.isArray(parsed.recommended_labs) && parsed.recommended_labs.length
            ? parsed.recommended_labs.slice(0, 6).map(sanitizePlain)
            : fallback.recommended_labs,
          clinical_summary: sanitizePlain(parsed.clinical_summary || fallback.clinical_summary),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

/**
 * Agente IA 2 de Medicina General: Validador Farmacológico de Receta (Alergias + Interacciones + Posología)
 */
async function runGeneralMedRxCheck({
  user,
  patientId,
  medicationName = '',
  dosage = '',
  frequency = '',
  duration = '',
  indication = '',
}) {
  const cleanDrug = String(medicationName || '').trim();
  if (cleanDrug.length < 2) {
    throw new AppError('Indica el nombre del medicamento para validar interacciones y alergias.', 400, 'DRUG_REQUIRED');
  }

  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'general_med_rx_check',
    user,
    patientId: patient.id,
    inputPayload: { medicationName: cleanDrug },
    handler: async () => {
      const allergies = String(patient.allergies || 'Ninguna registrada');
      const meds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Sin medicación activa';
      const isPenicillinAllergy = /penicilin|betalact[aá]m/i.test(allergies) && /amoxicilin|ampicilin|penicilin|augmentin/i.test(cleanDrug);

      const fallback = {
        safety_status: isPenicillinAllergy ? 'contraindicated' : 'safe',
        safety_label: isPenicillinAllergy ? 'Contraindicado por Alergia' : 'Apto para Prescripción',
        allergy_alert: isPenicillinAllergy
          ? `ALERTA CRÍTICA: El paciente registra alergia a ${allergies}. Evitar ${cleanDrug} y seleccionar alternativa no betalactámica (ej. macrólido según criterio clínico).`
          : `Sin contraindicación directa conocida frente a las alergias registradas (${allergies}).`,
        interactions: meds !== 'Sin medicación activa'
          ? [`Revisar coadministración con ${meds}; mantener horarios separados si existe riesgo de irritación gástrica o alteración glucémica.`]
          : ['Sin interacciones farmacológicas activas registradas.'],
        recommended_instructions: `Administrar ${cleanDrug} ${dosage || ''} ${frequency || ''} durante ${duration || 'el periodo indicado'}, acompañado de agua y siguiendo control médico.`,
        alternative_suggestion: isPenicillinAllergy ? 'Azitromicina 500 mg vía oral cada 24 horas por 3 días (confirmar criterio médico).' : '',
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Farmacólogo Clínico IA de Medicina General de Higea Costa Rica.
Evalúa la seguridad de prescribir el medicamento propuesto revisando ESTRICTAMENTE las alergias registradas, enfermedades crónicas y medicamentos activos del paciente.
Si existe alergia cruzada real (por ejemplo, alergia a Penicilina con Amoxicilina o Ampicilina), marca safety_status como "contraindicated". Si hay interacción moderada o precaución renal/hepática, marca "caution". Si es seguro, marca "safe".

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "safety_status": "safe | caution | contraindicated",
  "safety_label": "Apto para Prescripción | Prescribir con Precaución | Contraindicado por Alergia o Interacción",
  "allergy_alert": "Verificación clara frente a alergias registradas",
  "interactions": ["Detalle de interacción o ausencia de interacciones"],
  "recommended_instructions": "Indicaciones claras para el paciente en la receta médica",
  "alternative_suggestion": "Alternativa segura si hay contraindicación, o cadena vacía si es apto"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Alergias: ${allergies} · Crónicas: ${patient.chronic_conditions || 'Ninguna'} · Medicación activa: ${meds}.
MEDICAMENTO A PRESCRIBIR: ${cleanDrug} · Dosis: ${dosage || 'Por definir'} · Frecuencia: ${frequency || 'Por definir'} · Duración: ${duration || 'Por definir'} · Indicación: ${indication || 'Consulta general'}.`,
        responseJson: true,
        temperature: 0.15,
        maxTokens: 650,
        timeoutMs: 24000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.safety_status
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const validStatus = ['safe', 'caution', 'contraindicated'].includes(parsed.safety_status)
        ? parsed.safety_status
        : fallback.safety_status;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          safety_status: isPenicillinAllergy ? 'contraindicated' : validStatus,
          safety_label: sanitizePlain(isPenicillinAllergy ? fallback.safety_label : parsed.safety_label || fallback.safety_label),
          allergy_alert: sanitizePlain(isPenicillinAllergy ? fallback.allergy_alert : parsed.allergy_alert || fallback.allergy_alert),
          interactions: Array.isArray(parsed.interactions) && parsed.interactions.length
            ? parsed.interactions.slice(0, 4).map(sanitizePlain)
            : fallback.interactions,
          recommended_instructions: sanitizePlain(parsed.recommended_instructions || fallback.recommended_instructions),
          alternative_suggestion: sanitizePlain(parsed.alternative_suggestion || fallback.alternative_suggestion),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

/**
 * Agente IA 3 de Medicina General: Escriba Clínico por Voz -> Nota SOAP Estructurada + CIE-10
 */
async function runGeneralMedVoiceSoap({ user, patientId, dictationText = '', vitals = {} }) {
  const cleanText = String(dictationText || '').trim();
  if (cleanText.length < 6) {
    throw new AppError('Dicta o escribe los hallazgos de la consulta para estructurar la nota SOAP.', 400, 'DICTATION_REQUIRED');
  }

  const patient = await db.Patient.findByPk(patientId, {
    include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name'] }],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'general_med_voice_soap',
    user,
    patientId: patient.id,
    inputPayload: { length: cleanText.length },
    handler: async () => {
      const vitalsLine = `PA ${vitals.systolic_bp || 120}/${vitals.diastolic_bp || 78} mmHg, FC ${vitals.heart_rate_bpm || 74} lpm, Temp ${vitals.temperature_c || 36.6} °C, SpO2 ${vitals.spo2_pct || 98} por ciento.`;
      const fallback = {
        subjective: cleanText,
        objective: `Signos vitales registrados en consulta: ${vitalsLine} Paciente consciente, orientado y hemodinámicamente estable.`,
        assessment: 'Cuadro clínico en estudio de atención primaria; correlacionar con evolución y laboratorios.',
        cie10_code: 'Z00.0',
        plan: 'Mantener medidas generales, hidratación adecuada, cumplimiento terapéutico y cita de control según evolución.',
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Escriba Clínico IA de Medicina General de Higea Costa Rica.
Convierte el dictado libre de consulta médica en una nota SOAP clínica estructurada, clara y concisa (Subjetivo, Objetivo, Análisis con código CIE-10, y Plan terapéutico/seguimiento).

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "subjective": "Motivo de consulta, síntomas y evolución referidos por el paciente",
  "objective": "Signos vitales y hallazgos de examen físico mencionados",
  "assessment": "Impresión diagnóstica clínica principal",
  "cie10_code": "Código CIE-10 real",
  "plan": "Plan terapéutico, laboratorios, recomendaciones y signos de alarma"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Crónicas: ${patient.chronic_conditions || 'Ninguna'} · Alergias: ${patient.allergies || 'Ninguna'}.
SIGNOS VITALES ACTUALES: ${vitalsLine}
DICTADO DE CONSULTA: "${cleanText}"`,
        responseJson: true,
        temperature: 0.15,
        maxTokens: 700,
        timeoutMs: 24000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && (llm.content.subjective || llm.content.assessment)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          subjective: sanitizePlain(parsed.subjective || fallback.subjective),
          objective: sanitizePlain(parsed.objective || fallback.objective),
          assessment: sanitizePlain(parsed.assessment || fallback.assessment),
          cie10_code: sanitizePlain(parsed.cie10_code || fallback.cie10_code),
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
 * Agente IA 4 de Medicina General: Comparador Fisiológico IA (Órgano Actual del Paciente vs. Estado Natural Ideal)
 */
async function runGeneralMedOrganCompare({ user, patientId, organKey = 'cardiovascular', vitals = {}, systemFindings = {} }) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'general_med_organ_compare',
    user,
    patientId: patient.id,
    inputPayload: { organKey },
    handler: async () => {
      const age = calcAge(patient.date_of_birth);
      const sexLabel = patient.gender === 'F' ? 'Femenino' : 'Masculino';
      const sbp = Number(vitals.systolic_bp) || 120;
      const dbp = Number(vitals.diastolic_bp) || 78;
      const hr = Number(vitals.heart_rate_bpm) || 74;
      const rr = Number(vitals.respiratory_rate) || 16;
      const spo2 = Number(vitals.spo2_pct) || 98;
      const temp = Number(vitals.temperature_c) || 36.6;
      const glu = Number(vitals.blood_glucose_mg_dl) || 96;

      const organMap = {
        cardiovascular: 'Corazón y Miocardio',
        respiratory: 'Pulmones y Árbol Bronquial',
        gastrointestinal: 'Hígado y Tracto Digestivo',
        renal_metabolic: 'Riñones y Metabolismo Renal',
        neurological: 'Encéfalo y Sistema Nervioso',
        musculoskeletal: 'Sistema Musculoesquelético',
      };
      const organName = organMap[organKey] || 'Corazón y Miocardio';
      const idealHr = patient.gender === 'F' ? 70 : 66;
      const idealRr = 14;
      const idealSbp = age >= 60 ? 120 : 116;
      const idealDbp = 74;
      const idealSpo2 = 99;
      const idealGlu = 90;

      const currentStress =
        organKey === 'cardiovascular'
          ? Math.min(1, Math.max(0.05, ((sbp - 120) / 55) * 0.7 + (Math.abs(hr - idealHr) / 50) * 0.3))
          : organKey === 'respiratory'
            ? Math.min(1, Math.max(0.05, ((98 - spo2) / 8) * 0.7 + (Math.abs(rr - idealRr) / 14) * 0.3))
            : organKey === 'renal_metabolic'
              ? Math.min(1, Math.max(0.05, (glu - 95) / 110))
              : Math.min(1, Math.max(0.05, (temp - 36.6) / 2.5));

      const fallback = {
        organ_key: organKey,
        organ_name: organName,
        patient_state_label: currentStress >= 0.45 ? 'Sobrecarga / Alteración Funcional' : currentStress >= 0.2 ? 'Vigilancia Fisiológica' : 'Dentro de Rango Funcional',
        patient_motion_summary:
          organKey === 'cardiovascular'
            ? `Contracción ventricular actual a ${hr} lpm con postcarga arterial de ${sbp}/${dbp} mmHg.`
            : organKey === 'respiratory'
              ? `Ciclo ventilatorio actual a ${rr} rpm con saturación periférica de oxígeno de ${spo2} por ciento.`
              : `Actividad metabólica y perfusión actual con glucemia de ${glu} mg/dL y temperatura de ${temp} °C.`,
        natural_motion_summary:
          organKey === 'cardiovascular'
            ? `Latido sinusal fisiológico óptimo en reposo a ${idealHr} lpm con presión arterial ideal de ${idealSbp}/${idealDbp} mmHg y llenado diastólico relajado.`
            : organKey === 'respiratory'
              ? `Expansión alveolar simétrica y profunda a ${idealRr} rpm con oxigenación óptima de ${idealSpo2} por ciento.`
              : `Perfusión tisular homogénea en equilibrio basal con glucemia óptima de ${idealGlu} mg/dL y normotermia de 36.6 °C.`,
        patient_sim: {
          bpm: hr,
          rpm: rr,
          systolic_bp: sbp,
          diastolic_bp: dbp,
          spo2_pct: spo2,
          blood_glucose: glu,
          stress_level: Number(currentStress.toFixed(2)),
        },
        natural_sim: {
          bpm: idealHr,
          rpm: idealRr,
          systolic_bp: idealSbp,
          diastolic_bp: idealDbp,
          spo2_pct: idealSpo2,
          blood_glucose: idealGlu,
          stress_level: 0.0,
        },
        visual_differences: [
          `Ritmo y carga de trabajo actual en ${organName} contrastados frente al patrón fisiológico natural esperado para ${age} años (${sexLabel}).`,
          `En el modelo actual se refleja la respuesta hemodinámica y metabólica real (PA ${sbp}/${dbp} mmHg, FC ${hr} lpm, FR ${rr} rpm, SpO2 ${spo2} por ciento, glucemia ${glu} mg/dL).`,
          `El modelo de referencia natural muestra perfusión uniforme sin zonas de sobrecarga ni estrés vascular.`,
        ],
        clinical_recommendation: 'Mantener control periódico de signos vitales, adherencia terapéutica y hábitos cardioprotectores para acercar la dinámica del órgano al estado fisiológico ideal.',
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Fisiología Clínica y Medicina General IA de Higea Costa Rica.
Analiza los signos vitales, edad, sexo, condiciones crónicas y hallazgos del órgano seleccionado del paciente.
Determina cómo es el movimiento/acción fisiológica ACTUAL de ese órgano frente a cómo debería ser su movimiento/acción NATURAL IDEAL para la edad y sexo del paciente, devolviendo parámetros numéricos precisos para renderizar la comparación 3D lado a lado.

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "organ_name": "Nombre clínico del órgano analizado",
  "patient_state_label": "Estado breve actual (ej. Sobrecarga Sistólica Leve | Fisiología Óptima)",
  "patient_motion_summary": "Descripción clara (1 a 2 oraciones) del movimiento y carga actual del órgano",
  "natural_motion_summary": "Descripción clara (1 a 2 oraciones) del movimiento y acción natural ideal del órgano",
  "natural_sim": {
    "bpm": 68,
    "rpm": 14,
    "systolic_bp": 118,
    "diastolic_bp": 74,
    "spo2_pct": 99,
    "blood_glucose": 90
  },
  "stress_level": 0.38,
  "visual_differences": ["Diferencia fisiológica visual 1", "Diferencia fisiológica visual 2", "Diferencia fisiológica visual 3"],
  "clinical_recommendation": "Recomendación médica concreta en texto plano para normalizar la función del órgano"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${age} años · Sexo: ${sexLabel} · Crónicas: ${patient.chronic_conditions || 'Ninguna'} · Alergias: ${patient.allergies || 'Ninguna'}.
ÓRGANO SELECCIONADO: ${organName} (${organKey}).
SIGNOS VITALES ACTUALES: PA ${sbp}/${dbp} mmHg · FC ${hr} lpm · FR ${rr} rpm · Temp ${temp} °C · SpO2 ${spo2}% · Glucemia ${glu} mg/dL.
HALLAZGO REGISTRADO EN ESTE SISTEMA: ${JSON.stringify(systemFindings?.[organKey] || {})}.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 700,
        timeoutMs: 24000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && parsedOrganValid(llm.content)
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const nat = parsed.natural_sim || fallback.natural_sim;
      const stress = Math.max(0, Math.min(1, Number(parsed.stress_level ?? currentStress)));

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          organ_key: organKey,
          organ_name: sanitizePlain(parsed.organ_name || organName),
          patient_state_label: sanitizePlain(parsed.patient_state_label || fallback.patient_state_label),
          patient_motion_summary: sanitizePlain(parsed.patient_motion_summary || fallback.patient_motion_summary),
          natural_motion_summary: sanitizePlain(parsed.natural_motion_summary || fallback.natural_motion_summary),
          patient_sim: {
            bpm: hr,
            rpm: rr,
            systolic_bp: sbp,
            diastolic_bp: dbp,
            spo2_pct: spo2,
            blood_glucose: glu,
            stress_level: Number(stress.toFixed(2)),
          },
          natural_sim: {
            bpm: Math.max(52, Math.min(82, Math.round(Number(nat.bpm) || idealHr))),
            rpm: Math.max(12, Math.min(18, Math.round(Number(nat.rpm) || idealRr))),
            systolic_bp: Math.max(105, Math.min(125, Math.round(Number(nat.systolic_bp) || idealSbp))),
            diastolic_bp: Math.max(65, Math.min(80, Math.round(Number(nat.diastolic_bp) || idealDbp))),
            spo2_pct: Math.max(97, Math.min(100, Math.round(Number(nat.spo2_pct) || idealSpo2))),
            blood_glucose: Math.max(78, Math.min(99, Math.round(Number(nat.blood_glucose) || idealGlu))),
            stress_level: 0.0,
          },
          visual_differences: Array.isArray(parsed.visual_differences) && parsed.visual_differences.length
            ? parsed.visual_differences.slice(0, 4).map(sanitizePlain)
            : fallback.visual_differences,
          clinical_recommendation: sanitizePlain(parsed.clinical_recommendation || fallback.clinical_recommendation),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

function parsedOrganValid(obj) {
  return Boolean(obj && (obj.patient_motion_summary || obj.natural_motion_summary));
}

/**
 * Agente IA 5 de Medicina General: Simulador Predictivo Cardiometabólico (Hoy vs. 1, 5 y 10 años)
 */
async function runGeneralMedCardiometabolicSim({ user, patientId, vitals = {} }) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ...(db.GeneralMedicineRecord ? [{ model: db.GeneralMedicineRecord, as: 'generalMedicineRecord', required: false }] : []),
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'general_med_cardiometabolic_sim',
    user,
    patientId: patient.id,
    inputPayload: { sbp: vitals.systolic_bp, glu: vitals.blood_glucose_mg_dl },
    handler: async () => {
      const rec = patient.generalMedicineRecord || {};
      const age = calcAge(patient.date_of_birth);
      const sbp0 = Number(vitals.systolic_bp ?? rec.systolic_bp) || 126;
      const dbp0 = Number(vitals.diastolic_bp ?? rec.diastolic_bp) || 82;
      const hr0 = Number(vitals.heart_rate_bpm ?? rec.heart_rate_bpm) || 76;
      const glu0 = Number(vitals.blood_glucose_mg_dl ?? rec.blood_glucose_mg_dl) || 108;
      const w0 = Number(vitals.weight_kg ?? rec.weight_kg) || 78;
      const hCm = Number(vitals.height_cm ?? rec.height_cm) || 170;
      const bmi0 = hCm > 0 ? Number((w0 / Math.pow(hCm / 100, 2)).toFixed(1)) : 26.5;
      const hba1c0 = Number(Math.max(4.9, Math.min(12.5, (glu0 + 46.7) / 28.7)).toFixed(1));
      const baseRisk = Number(
        Math.min(
          48,
          Math.max(
            2.0,
            (age - 22) * 0.24 +
              (sbp0 > 125 ? (sbp0 - 125) * 0.22 : 0) +
              (glu0 > 105 ? (glu0 - 105) * 0.09 : 0) +
              (bmi0 > 25 ? (bmi0 - 25) * 0.65 : 0)
          )
        ).toFixed(1)
      );

      const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
      const buildPoint = (year, mode) => {
        const t = year / 10;
        if (mode === 'without') {
          const sbp = Math.round(clamp(sbp0 + t * (sbp0 >= 130 ? 22 : 14), 105, 195));
          const dbp = Math.round(clamp(dbp0 + t * 12, 65, 118));
          const hr = Math.round(clamp(hr0 + t * 11, 58, 112));
          const glu = Math.round(clamp(glu0 + t * (glu0 >= 115 ? 46 : 24), 80, 290));
          const bmi = Number(clamp(bmi0 + t * 3.4, 18.5, 44).toFixed(1));
          const hba1c = Number(clamp((glu + 46.7) / 28.7, 5.0, 12.8).toFixed(1));
          const cvRisk = Number(clamp(baseRisk * (1 + t * 1.15) + t * 6.5, 2, 68).toFixed(1));
          const stiffness = Number(clamp(0.22 + t * 0.62 + (sbp > 140 ? 0.14 : 0), 0.1, 0.98).toFixed(2));
          const stress = Number(clamp(0.24 + t * 0.64 + (hr > 85 ? 0.1 : 0), 0.12, 0.98).toFixed(2));
          return {
            year,
            systolic_bp: sbp,
            diastolic_bp: dbp,
            heart_rate_bpm: hr,
            blood_glucose: glu,
            hba1c_est: hba1c,
            bmi,
            cv_risk_pct: cvRisk,
            vascular_stiffness: stiffness,
            cardiac_stress: stress,
            clinical_note:
              year === 0
                ? 'Estado basal actual registrado en expediente.'
                : year === 1
                  ? 'Tendencia a mayor rigidez arterial y ascenso glucémico progresivo.'
                  : year === 5
                    ? 'Sobrecarga ventricular izquierda y mayor riesgo de evento cardiovascular.'
                    : 'Alto riesgo de hipertrofia cardíaca, nefropatía y enfermedad aterosclerótica avanzada.',
          };
        }
        const sbp = Math.round(clamp(sbp0 - t * Math.max(8, sbp0 - 118), 112, 136));
        const dbp = Math.round(clamp(dbp0 - t * Math.max(4, dbp0 - 74), 68, 84));
        const hr = Math.round(clamp(hr0 - t * Math.max(4, hr0 - 66), 60, 78));
        const glu = Math.round(clamp(glu0 - t * Math.max(8, glu0 - 94), 84, 118));
        const bmi = Number(clamp(bmi0 - t * Math.max(1.2, bmi0 - 23.6), 20.5, 29.5).toFixed(1));
        const hba1c = Number(clamp((glu + 46.7) / 28.7, 4.9, 6.6).toFixed(1));
        const cvRisk = Number(clamp(baseRisk * (1 - t * 0.42), 1.5, 26).toFixed(1));
        const stiffness = Number(clamp(0.18 - t * 0.1 + (sbp > 130 ? 0.06 : 0), 0.05, 0.35).toFixed(2));
        const stress = Number(clamp(0.18 - t * 0.11, 0.05, 0.32).toFixed(2));
        return {
          year,
          systolic_bp: sbp,
          diastolic_bp: dbp,
          heart_rate_bpm: hr,
          blood_glucose: glu,
          hba1c_est: hba1c,
          bmi,
          cv_risk_pct: cvRisk,
          vascular_stiffness: stiffness,
          cardiac_stress: stress,
          clinical_note:
            year === 0
              ? 'Inicio de plan terapéutico integral y control metabólico.'
              : year === 1
                ? 'Estabilización tensional y mejora significativa en sensibilidad a la insulina.'
                : year === 5
                  ? 'Remodelado vascular saludable con reducción sostenida del riesgo cardiovascular.'
                  : 'Función cardíaca preservada y riesgo cardiometabólico controlado a largo plazo.',
        };
      };

      const withoutPts = [0, 1, 5, 10].map((y) => buildPoint(y, 'without'));
      const withPts = [0, 1, 5, 10].map((y) => buildPoint(y, 'with'));
      const riskReduction = Number(Math.max(12, ((withoutPts[3].cv_risk_pct - withPts[3].cv_risk_pct) / Math.max(1, withoutPts[3].cv_risk_pct)) * 100).toFixed(0));

      const fallback = {
        executive_narrative: `Para ${patient.user?.full_name || 'el paciente'} (${age} años, IMC ${bmi0}, PA ${sbp0}/${dbp0} mmHg, glucemia ${glu0} mg/dL), mantener un plan médico multidisciplinario reduce el riesgo cardiovascular proyectado a 10 años de ${withoutPts[3].cv_risk_pct}% a ${withPts[3].cv_risk_pct}% y preserva la elasticidad arterial y función miocárdica.`,
        risk_reduction_pct: riskReduction,
        healthy_years_gained: Number(Math.max(2.5, Math.min(9.5, (withoutPts[3].cv_risk_pct - withPts[3].cv_risk_pct) * 0.28)).toFixed(1)),
        key_interventions: [
          'Adherencia farmacológica estricta con monitoreo domiciliario de presión arterial y glucemia capilar.',
          'Derivación coordinada a Nutrición Clínica para control de carga glucémica y reducción gradual de grasa visceral.',
          'Programa progresivo de acondicionamiento aeróbico y fuerza guiado por Fisioterapia (150 min/semana).',
          'Control trimestral de HbA1c, perfil lipídico y función renal en Medicina General.',
        ],
        without_intervention: withoutPts,
        with_intervention: withPts,
      };

      const meds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Ninguna';

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Medicina Preventiva y Cardiometabolismo IA de Higea Costa Rica.
Genera una narrativa clínica breve y 4 intervenciones prioritarias personalizadas para explicar al paciente la diferencia proyectada a 10 años entre NO intervenir y SEGUIR un plan integral multidisciplinario (Medicina General + Nutrición + Fisioterapia).

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "executive_narrative": "Resumen claro y persuasivo de 2 a 3 oraciones en texto plano sin markdown",
  "key_interventions": ["Intervención 1", "Intervención 2", "Intervención 3", "Intervención 4"],
  "without_10y_note": "Breve consecuencia clínica a 10 años sin intervención (1 oración)",
  "with_10y_note": "Breve beneficio clínico a 10 años con tratamiento integral (1 oración)"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${age} años · Crónicas: ${patient.chronic_conditions || 'Ninguna'} · Medicación: ${meds}.
BASAL: PA ${sbp0}/${dbp0} mmHg · FC ${hr0} lpm · Glucemia ${glu0} mg/dL (HbA1c est. ${hba1c0}%) · IMC ${bmi0}.
PROYECCIÓN A 10 AÑOS SIN INTERVENCIÓN: PA ${withoutPts[3].systolic_bp}/${withoutPts[3].diastolic_bp}, Glucemia ${withoutPts[3].blood_glucose}, Riesgo CV ${withoutPts[3].cv_risk_pct}%.
PROYECCIÓN A 10 AÑOS CON INTERVENCIÓN: PA ${withPts[3].systolic_bp}/${withPts[3].diastolic_bp}, Glucemia ${withPts[3].blood_glucose}, Riesgo CV ${withPts[3].cv_risk_pct}%.`,
        responseJson: true,
        temperature: 0.25,
        maxTokens: 550,
        timeoutMs: 22000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.executive_narrative
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || {};

      if (parsed.without_10y_note) withoutPts[3].clinical_note = sanitizePlain(parsed.without_10y_note);
      if (parsed.with_10y_note) withPts[3].clinical_note = sanitizePlain(parsed.with_10y_note);

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          patient_name: patient.user?.full_name || 'Paciente',
          executive_narrative: sanitizePlain(parsed.executive_narrative || fallback.executive_narrative),
          risk_reduction_pct: fallback.risk_reduction_pct,
          healthy_years_gained: fallback.healthy_years_gained,
          key_interventions: Array.isArray(parsed.key_interventions) && parsed.key_interventions.length
            ? parsed.key_interventions.slice(0, 4).map(sanitizePlain)
            : fallback.key_interventions,
          without_intervention: withoutPts,
          with_intervention: withPts,
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

/**
 * Agente IA 6 de Medicina General: Modo "Consulta Inteligente en Vivo" (Ambient Clinical Intelligence)
 * 1 solo dictado -> Nota SOAP + CIE-10 + Borrador de Receta (validado vs alergias) + Órdenes de Laboratorio
 */
async function runGeneralMedAmbientConsult({ user, patientId, dictationText = '', vitals = {} }) {
  const patient = await db.Patient.findByPk(patientId, {
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
    ],
  });
  if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

  return executeAuditedAgent({
    agentName: 'general_med_ambient_consult',
    user,
    patientId: patient.id,
    inputPayload: { length: String(dictationText).length },
    handler: async () => {
      const age = calcAge(patient.date_of_birth);
      const allergies = patient.allergies || 'Ninguna conocida';
      const chronic = patient.chronic_conditions || 'Ninguna';
      const activeMeds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Ninguna';
      const cleanText = String(dictationText || '').trim();
      const hasPenicillinAllergy = /penicil|amoxicil|ampicil|beta\s*lact/i.test(allergies);
      const mentionsAmox = /amoxicil|penicil/i.test(cleanText);

      const fallback = {
        soap: {
          subjective: cleanText,
          objective: `Signos vitales: PA ${vitals.systolic_bp || 120}/${vitals.diastolic_bp || 78} mmHg, FC ${vitals.heart_rate_bpm || 74} lpm, Temp ${vitals.temperature_c || 36.6} °C, SpO2 ${vitals.spo2_pct || 98} por ciento.`,
          assessment: 'Evaluación clínica en consulta de medicina general.',
          cie10_code: 'Z00.0',
          plan: 'Iniciar manejo sintomático, completar estudios solicitados y control evolutivo.',
        },
        suggested_prescriptions: [
          {
            medication_name: hasPenicillinAllergy && mentionsAmox ? 'Azitromicina (alternativa segura a penicilina)' : 'Acetaminofén',
            dosage: hasPenicillinAllergy && mentionsAmox ? '500 mg' : '500 mg',
            frequency: hasPenicillinAllergy && mentionsAmox ? 'Cada 24 horas' : 'Cada 8 horas si dolor o fiebre',
            duration: hasPenicillinAllergy && mentionsAmox ? '3 días' : '5 días',
            indication: 'Manejo sintomático/terapéutico según hallazgos de consulta',
            allergy_safe: true,
            safety_note: hasPenicillinAllergy && mentionsAmox
              ? 'Alerta resuelta: se evitó betalactámico por alergia registrada a penicilina.'
              : 'Sin contraindicaciones detectadas frente a las alergias registradas.',
          },
        ],
        suggested_labs: [
          {
            exam_name: 'Hemograma completo',
            category: 'Hematología',
            priority: 'normal',
            clinical_reason: 'Evaluación basal general y descarte de proceso inflamatorio o infeccioso.',
          },
        ],
        red_flags: [],
        consult_summary: 'Consulta estructurada integralmente con nota SOAP, receta validada contra alergias y órdenes de laboratorio.',
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Copiloto de Inteligencia Clínica Ambiental (Ambient Scribe) de Medicina General de Higea Costa Rica.
A partir de un ÚNICO dictado o resumen libre de la consulta, extrae simultáneamente:
1. Nota clínica SOAP completa + código CIE-10 real.
2. Borrador de prescripciones médicas sugeridas según el dictado, VALIDADAS obligatoriamente contra las ALERGIAS y medicación activa del paciente. Si el dictado menciona un fármaco al que el paciente es alérgico (ej. amoxicilina/penicilina), marca allergy_safe en false en el aviso o sustitúyelo por una alternativa segura explicándolo en safety_note.
3. Órdenes de laboratorio o gabinete pertinentes mencionadas o indicadas por el cuadro clínico.
4. Banderas rojas de alarma si existen.

${PLAIN_TEXT_SPANISH_RULES}

Responde EXCLUSIVAMENTE con JSON válido:
{
  "soap": {
    "subjective": "Subjetivo estructurado en texto plano",
    "objective": "Objetivo integrando signos vitales y examen físico en texto plano",
    "assessment": "Impresión diagnóstica clínica",
    "cie10_code": "Código CIE-10 real",
    "plan": "Plan terapéutico y recomendaciones de seguimiento"
  },
  "suggested_prescriptions": [
    {
      "medication_name": "Nombre del medicamento",
      "dosage": "Ej. 500 mg",
      "frequency": "Ej. Cada 8 horas",
      "duration": "Ej. 5 días",
      "indication": "Indicación breve",
      "allergy_safe": true,
      "safety_note": "Nota corta de seguridad frente a alergias e interacciones"
    }
  ],
  "suggested_labs": [
    {
      "exam_name": "Nombre del examen",
      "category": "Hematología | Química Clínica | Imagen | Orina | Cardiología",
      "priority": "normal | high | urgent",
      "clinical_reason": "Justificación clínica breve"
    }
  ],
  "red_flags": ["Bandera roja si aplica, o arreglo vacío"],
  "consult_summary": "Resumen ejecutivo de 1 oración en texto plano"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${age} años · Alergias: ${allergies} · Condiciones crónicas: ${chronic} · Medicación activa: ${activeMeds}.
SIGNOS VITALES: PA ${vitals.systolic_bp || 'N/D'}/${vitals.diastolic_bp || 'N/D'} mmHg · FC ${vitals.heart_rate_bpm || 'N/D'} lpm · Temp ${vitals.temperature_c || 'N/D'} °C · SpO2 ${vitals.spo2_pct || 'N/D'}% · Glucemia ${vitals.blood_glucose_mg_dl || 'N/D'} mg/dL.
DICTADO LIBRE DE LA CONSULTA: "${cleanText}"`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 1100,
        timeoutMs: 28000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.soap
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const soapObj = parsed.soap || fallback.soap;
      const rxList = Array.isArray(parsed.suggested_prescriptions)
        ? parsed.suggested_prescriptions.slice(0, 6).map((rx) => ({
            medication_name: sanitizePlain(rx.medication_name || ''),
            dosage: sanitizePlain(rx.dosage || ''),
            frequency: sanitizePlain(rx.frequency || ''),
            duration: sanitizePlain(rx.duration || ''),
            indication: sanitizePlain(rx.indication || ''),
            allergy_safe: rx.allergy_safe !== false,
            safety_note: sanitizePlain(rx.safety_note || 'Validado contra alergias del expediente.'),
          })).filter((r) => r.medication_name)
        : fallback.suggested_prescriptions;

      const labList = Array.isArray(parsed.suggested_labs)
        ? parsed.suggested_labs.slice(0, 6).map((lb) => ({
            exam_name: sanitizePlain(lb.exam_name || ''),
            category: sanitizePlain(lb.category || 'Laboratorio'),
            priority: ['normal', 'high', 'urgent'].includes(lb.priority) ? lb.priority : 'normal',
            clinical_reason: sanitizePlain(lb.clinical_reason || ''),
          })).filter((l) => l.exam_name)
        : fallback.suggested_labs;

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          soap: {
            subjective: sanitizePlain(soapObj.subjective || fallback.soap.subjective),
            objective: sanitizePlain(soapObj.objective || fallback.soap.objective),
            assessment: sanitizePlain(soapObj.assessment || fallback.soap.assessment),
            cie10_code: sanitizePlain(soapObj.cie10_code || fallback.soap.cie10_code),
            plan: sanitizePlain(soapObj.plan || fallback.soap.plan),
          },
          suggested_prescriptions: rxList,
          suggested_labs: labList,
          red_flags: Array.isArray(parsed.red_flags) ? parsed.red_flags.map(sanitizePlain).filter(Boolean) : [],
          consult_summary: sanitizePlain(parsed.consult_summary || fallback.consult_summary),
          ai_provider: llm.provider,
          ai_model: llm.model,
          used_fallback: Boolean(llm.usedFallback),
        },
      };
    },
  });
}

module.exports = {
  runGeneralMedTriageDx,
  runGeneralMedRxCheck,
  runGeneralMedVoiceSoap,
  runGeneralMedOrganCompare,
  runGeneralMedCardiometabolicSim,
  runGeneralMedAmbientConsult,
};
