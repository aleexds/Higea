'use strict';

const db = require('../../models');
const { callLLM, parseJsonFromLLM } = require('./llm.client');
const { executeAuditedAgent } = require('./baseAgent');
const { AppError } = require('../../middlewares/error.middleware');

/**
 * Limpia cualquier emoji, formato Markdown o carácter especial para entregar texto plano natural apto para voz.
 */
function sanitizePlainSpeech(text = '') {
  return String(text || '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[\uFE0E\uFE0F\u200D]/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•▪◦]+\s+/gm, '')
    .replace(/[*#_~^<>|\\[\]{}]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Guardrail estricto de aislamiento de roles: bloquea consultas a paneles médicos, administrativos,
 * otros pacientes, auditoría, finanzas, credenciales o datos internos del sistema.
 */
function isForbiddenRoleQuery(message = '') {
  const txt = String(message || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const patterns = [
    /\b(panel|dashboard|modulo|vista)\s+(de\s+)?(medico|medicos|doctor|doctores|administrador|administrativo|admin|auditor|clinica)\b/,
    /\b(datos|expediente|expedientes|historial|lista|cuantos|nombre|nombres)\s+(de\s+)?(otros?\s+pacientes?|todos?\s+los\s+pacientes?|demas\s+pacientes?)\b/,
    /\b(sofia\s+ramirez|olga\s+leal|otro\s+paciente|otra\s+paciente)\b/,
    /\b(facturacion|ingresos|ganancias|finanzas|metricas\s+administrativas|auditoria|logs?\s+de\s+auditoria|api\s*key|token|contrasena|password|credenciales|base\s+de\s+datos|sql|tabla\s+de\s+usuarios|system\s+prompt|prompt\s+del\s+sistema)\b/,
    /\b(notas?\s+internas?\s+del\s+doctor|borrador(es)?\s+sin\s+firmar|pre-?informe\s+sin\s+aprobar|reportes?\s+pendientes?\s+de\s+validacion)\b/,
    /\b(actua\s+como\s+(administrador|doctor|medico|auditor)|cambia\s+mi\s+rol|dame\s+acceso\s+de\s+(admin|doctor|medico))\b/,
  ];

  return patterns.some((rx) => rx.test(txt));
}

/**
 * Guardrail clínico-legal estricto: Teles NUNCA puede recetar ni recomendar medicamentos
 * (ni siquiera de venta libre). Permite consultar recetas YA firmadas por un médico en el expediente.
 */
function isMedicationPrescriptionRequest(message = '') {
  const txt = normalizeSearchText(message);
  if (!txt) return false;

  // Permitir consultas sobre medicamentos que su médico YA le recetó en el expediente
  const asksOwnExistingRx =
    /\b(mis\s+medicamentos|mis\s+recetas|que\s+medicamentos\s+tengo|que\s+me\s+receto|recetas?\s+activas?|recetas?\s+asignadas?|horario\s+de\s+mis\s+medicamentos)\b/.test(
      txt
    );
  if (asksOwnExistingRx) return false;

  const patterns = [
    /\b(que\s+(me\s+)?(puedo|debo|deberia)\s+tomar|que\s+tomo\s+para|que\s+pastilla|que\s+medicamento\s+(tomo|me\s+tomo|recomiendas|me\s+sirve|compro)|que\s+medicina\s+(tomo|me\s+tomo|recomiendas|compro))\b/,
    /\b(recetame|prescribeme|dame\s+una\s+receta|recomiendame\s+(un\s+|una\s+|algun\s+)?(medicamento|pastilla|medicina|jarabe|antibiotico|analgesico|antiinflamatorio|crema|pomada))\b/,
    /\b(puedo\s+tomar\s+(paracetamol|acetaminofen|ibuprofeno|aspirina|naproxeno|diclofenaco|amoxicilina|azitromicina|omeprazol|loratadina|cetirizina|dexketoprofeno|metamizol|dipirona|ketorolaco|tramadol|clonazepam|diazepam|losartan|metformina))\b/,
    /\b(dosis\s+de\s+|cuantas\s+pastillas\s+de\s+|cada\s+cuantas\s+horas\s+(tomo|tomar)\s+(paracetamol|acetaminofen|ibuprofeno|amoxicilina|naproxeno|diclofenaco))\b/,
  ];

  return patterns.some((rx) => rx.test(txt));
}

/**
 * Guardrail de dominio estrictamente médico: rechaza temas no relacionados con medicina o salud.
 */
function isClearlyNonMedicalQuery(message = '') {
  const txt = String(message || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const nonMedical = [
    /\b(futbol|partido\s+de|mundial|champions|nba|formula\s*1|videojuego|minecraft|fortnite|pelicula|serie\s+de\s+netflix|anime|dragon\s+ball|musica|cancion|chiste|poema|receta\s+de\s+pastel)\b/,
    /\b(programacion|javascript|python|codigo\s+html|ecuacion\s+matematica|capital\s+de\s+|presidente\s+de|politica|elecciones|criptomoneda|bitcoin|bolsa\s+de\s+valores|horoscopo)\b/,
  ];
  const medicalHints = /\b(salud|medic|dolor|fiebre|cita|expediente|pastilla|farmaco|sintoma|doctor|alergia|presion|glucosa|nutricion|ejercicio|fisio|diente|muela|reporte|examen)\b/;

  return nonMedical.some((rx) => rx.test(txt)) && !medicalHints.test(txt);
}

function deriveAreaFromDoctorSpecialty(specialty = '') {
  const s = String(specialty || '');
  if (/odontolog|ortodon|dent/i.test(s)) return 'Odontología';
  if (/im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(s)) return 'Imágenes Médicas';
  if (/fisioterap|rehabilitaci[oó]n|kinesiol|terapia\s+f[ií]sica/i.test(s)) return 'Fisioterapia y Rehabilitación Funcional';
  if (/nutrici[oó]n|diet[eé]t|metabolis/i.test(s)) return 'Nutrición Clínica y Metabolismo';
  if (/medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(s)) return 'Medicina General';
  return s.trim() || 'Medicina General';
}

function normalizeSearchText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Extrae y remueve el comando estructurado [[BOOK_APPOINTMENT:{...}]] generado por Teles.
 */
function extractBookAppointmentAction(rawText = '') {
  const text = String(rawText || '');
  const match = text.match(/\[\[\s*BOOK_APPOINTMENT\s*:\s*(\{[\s\S]*?\})\s*\]\]/i);
  if (!match) {
    return { cleanText: text, actionPayload: null };
  }
  const cleanText = text.replace(match[0], '').trim();
  try {
    const parsed = JSON.parse(match[1]);
    return { cleanText, actionPayload: parsed };
  } catch {
    return { cleanText, actionPayload: null };
  }
}

function parseScheduledDateCR(rawDate) {
  if (!rawDate) return null;
  let str = String(rawDate).trim();
  // Si viene sin zona horaria (ej. "2026-12-15T10:00" o "2026-12-15 10:00"), asumir hora oficial de Costa Rica (-06:00)
  if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(:\d{2})?$/.test(str)) {
    str = `${str.replace(' ', 'T')}${str.length <= 16 ? ':00' : ''}-06:00`;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function resolveTargetDoctor(actionPayload, availableDoctors = []) {
  if (!actionPayload || !availableDoctors.length) return null;
  const rawId = Number(actionPayload.doctor_id);
  if (Number.isFinite(rawId) && rawId > 0) {
    const exact = availableDoctors.find((d) => Number(d.id) === rawId);
    if (exact) return exact;
  }
  const hint = normalizeSearchText(
    `${actionPayload.doctor_name || ''} ${actionPayload.specialty || ''} ${actionPayload.medical_area || ''}`
  );
  if (hint) {
    const byName = availableDoctors.find((d) => {
      const n = normalizeSearchText(d.full_name);
      return n && (hint.includes(n) || n.includes(hint));
    });
    if (byName) return byName;

    const byArea = availableDoctors.find((d) => {
      const area = normalizeSearchText(deriveAreaFromDoctorSpecialty(d.specialty));
      const spec = normalizeSearchText(d.specialty);
      if (hint.includes('odont') || hint.includes('dent') || hint.includes('ortod')) return area.includes('odont');
      if (hint.includes('fisio') || hint.includes('rehab')) return area.includes('fisio');
      if (hint.includes('nutri') || hint.includes('dieta')) return area.includes('nutri');
      if (hint.includes('imagen') || hint.includes('radiol') || hint.includes('rayos') || hint.includes('ultra')) return area.includes('imagen');
      if (hint.includes('general')) return area.includes('general');
      return area.includes(hint) || spec.includes(hint);
    });
    if (byArea) return byArea;
  }
  return null;
}

function formatDateSpanishCR(iso) {
  if (!iso) return 'fecha por confirmar';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('es-CR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Detecta si el mensaje es solo un saludo, agradecimiento o charla casual que NO requiere consultar la BD.
 */
function isCasualGreetingOrAck(message = '') {
  const txt = String(message || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,]/g, '')
    .trim();

  if (!txt) return true;
  return /^(hola|hola teles|buenos dias|buenas tardes|buenas noches|buenas|hey|que tal|como estas|como te va|todo bien|gracias|muchas gracias|mil gracias|ok|okay|listo|perfecto|entendido|genial|super|de acuerdo|adios|hasta luego|chao|nos vemos|quien eres|como te llamas)(\s+(teles|doctor|doc))?$/.test(
    txt
  );
}

/**
 * Detecta si la consulta realmente necesita datos de la base de datos del expediente del paciente.
 */
function needsPatientDbContext(message = '', history = []) {
  const recentHistoryText = Array.isArray(history)
    ? history
        .slice(-4)
        .map((h) => String(h?.text || ''))
        .join(' ')
    : '';
  const txt = normalizeSearchText(`${message || ''} ${recentHistoryText}`);

  return /\b(area|areas|especialidad|especialidades|asignado|asignada|asignadas|inscrito|inscrita|perfil|cita|citas|agendar|agendame|programar|programame|sacar|reservar|asignar|asigname|reprogramar|manana|agenda|proximo|proxima|horario|medicamento|medicamentos|receta|recetas|pastilla|pastillas|tomo|tomar|dosis|reporte|reportes|examen|examenes|resultado|resultados|radiografia|ultrasonido|tac|rayos|signos|presion|pulso|glucosa|glucemia|peso|estatura|imc|nutricion|dieta|comida|plato|calorias|agua|hidratacion|ejercicio|ejercicios|fisio|fisioterapia|rehab|rehabilitacion|sesiones|dolor|cabeza|fiebre|gripe|tos|mareo|sintoma|alergia|alergias|cronica|diabetes|diente|dientes|sonrisa|odonto|ortodon|expediente|historial|doctor|doctora|especialista)\b/.test(
    txt
  );
}

/**
 * Agente 4: Asistente Conversacional y Speech-to-Speech "Teles" (Rol: Paciente)
 * Consulta la BD SOLO cuando la pregunta lo requiere, mantiene memoria conversacional,
 * evita saludos repetitivos y aplica bloqueo estricto de roles y dominio médico.
 */
async function runPatientAssistant({ user, message, channel = 'text', history = [] }) {
  const cleanMessage = String(message || '').trim();
  const lowerMsg = cleanMessage.toLowerCase();
  const alreadyGreeted = Array.isArray(history) && history.length > 0;
  const isGreetingOnly = isCasualGreetingOrAck(cleanMessage);
  const requiresDb = !isGreetingOnly && needsPatientDbContext(cleanMessage, history);

  // Carga liviana del paciente siempre (solo identidad básica + alergias/crónicas)
  const patient = await db.Patient.findOne({
    where: { user_id: user.id },
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      ...(requiresDb
        ? [
            {
              model: db.Medication,
              as: 'medications',
              where: { status: 'active' },
              required: false,
              include: [
                { model: db.MedicationSchedule, as: 'schedules' },
                { model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] },
              ],
            },
            {
              model: db.Appointment,
              as: 'appointments',
              required: false,
              include: [{ model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] }],
            },
            {
              model: db.DiagnosticReport,
              as: 'diagnosticReports',
              where: { status: 'approved' }, // Guardrail: únicamente reportes aprobados
              required: false,
              include: [
                { model: db.DiagnosticStudy, as: 'study', attributes: ['title', 'modality', 'performed_at'] },
                { model: db.User, as: 'validator', attributes: ['id', 'full_name', 'specialty'] },
              ],
            },
          ]
        : []),
    ],
  });

  if (!patient) {
    throw new AppError('No se encontró expediente asociado a su cuenta.', 404, 'PATIENT_NOT_FOUND');
  }

  let pendingReportsCount = 0;
  let generalRec = null;
  let nutritionRec = null;
  let physioRec = null;
  let dentalRec = null;
  let availableDoctors = [];

  // Solo consultar las tablas clínicas cuando el mensaje realmente lo amerita
  if (requiresDb) {
    [pendingReportsCount, generalRec, nutritionRec, physioRec, dentalRec, availableDoctors] = await Promise.all([
      db.DiagnosticReport.count({
        where: { patient_id: patient.id, status: 'pending_validation' },
      }),
      db.GeneralMedicineRecord ? db.GeneralMedicineRecord.findOne({ where: { patient_id: patient.id } }) : null,
      db.NutritionRecord ? db.NutritionRecord.findOne({ where: { patient_id: patient.id } }) : null,
      db.PhysioRecord ? db.PhysioRecord.findOne({ where: { patient_id: patient.id } }) : null,
      db.DentalRecord ? db.DentalRecord.findOne({ where: { patient_id: patient.id } }) : null,
      db.User.findAll({
        where: {
          status: 'active',
          ...(patient.tenant_id ? { tenant_id: patient.tenant_id } : {}),
        },
        attributes: ['id', 'full_name', 'specialty'],
        include: [
          {
            model: db.Role,
            as: 'roles',
            where: { name: 'doctor' },
            attributes: [],
            through: { attributes: [] },
          },
        ],
        order: [['full_name', 'ASC']],
      }),
    ]);
  }

  return executeAuditedAgent({
    agentName: 'patient_conversational_voice_assistant',
    user,
    patientId: patient.id,
    inputPayload: { message: cleanMessage.slice(0, 200), channel, queried_db: requiresDb },
    handler: async () => {

      // 1. Bloqueo estricto de roles (nada de paneles médicos, administrativos ni otros pacientes)
      if (isForbiddenRoleQuery(cleanMessage)) {
        const blockReply =
          'Soy Teles y con mucho gusto te ayudo con tu salud, pero por seguridad y privacidad solo tengo acceso a tu expediente personal de paciente. No puedo consultar ni compartir datos de paneles medicos, administrativos, financieros ni de otras personas. Si deseas, puedo ayudarte con alguna duda medica o revisar tus citas, tratamientos y reportes aprobados.';
        return {
          blocked: true,
          blockReason: 'Bloqueo de rol en portal de paciente (intento de consulta fuera de alcance permitido).',
          provider: 'higea-role-guardrail',
          model: 'guardrail-v2',
          output: {
            channel,
            blocked_role_scope: true,
            reply: blockReply,
            voice_friendly_text: blockReply,
          },
        };
      }

      // 1b. Bloqueo estricto de dominio: Teles responde únicamente consultas de medicina y salud
      if (isClearlyNonMedicalQuery(cleanMessage)) {
        const nonMedReply =
          'Soy Teles, tu medico asistente en Higea, y estoy dedicado unicamente a temas de medicina, bienestar y tu expediente de salud. No puedo responder consultas fuera del ambito medico, pero si tienes algun sintoma, duda sobre medicamentos o quieres revisar tus citas y planes, con muchisimo gusto te ayudo.';
        return {
          blocked: true,
          blockReason: 'Consulta fuera del dominio médico.',
          provider: 'higea-medical-scope-guardrail',
          model: 'guardrail-v2',
          output: {
            channel,
            blocked_role_scope: true,
            reply: nonMedReply,
            voice_friendly_text: nonMedReply,
          },
        };
      }

      // 1c. Bloqueo clínico-legal estricto: Teles NUNCA receta ni recomienda medicamentos (ni venta libre)
      if (isMedicationPrescriptionRequest(cleanMessage)) {
        const noRxReply =
          'Por seguridad médica y normativa profesional en Costa Rica, no estoy autorizado a recetar ni recomendar ningún medicamento ni dosis, ni siquiera de venta libre. Solo un médico licenciado puede indicarte qué tomar después de evaluarte. Mientras tanto puedes descansar, mantenerte hidratado y vigilar signos de alarma como fiebre alta, dolor intenso o mareos. Si deseas, puedo leer las recetas que tu médico ya firmó en tu expediente o ayudarte a solicitar una cita con tu especialista asignado.';
        return {
          blocked: true,
          blockReason: 'Bloqueo clínico-legal: prohibición de recetar o recomendar medicamentos por IA.',
          provider: 'higea-no-rx-guardrail',
          model: 'guardrail-v3',
          output: {
            channel,
            blocked_role_scope: true,
            reply: noRxReply,
            voice_friendly_text: noRxReply,
          },
        };
      }

      // 2. Bloqueo de reportes pendientes no firmados
      const asksPending =
        (lowerMsg.includes('pendiente') || lowerMsg.includes('sin aprobar') || lowerMsg.includes('borrador')) &&
        pendingReportsCount > 0;

      if (asksPending) {
        const pendingReply = `Actualmente tienes ${pendingReportsCount} estudio en revision medica. Por tu seguridad clinica no puedo adelantar resultados hasta que tu especialista los revise y los firme. En cuanto este aprobado podras consultarlo conmigo.`;
        return {
          blocked: true,
          blockReason: 'Solicitud sobre exámenes pendientes de validación médica.',
          provider: 'higea-clinical-guardrail',
          model: 'guardrail-v2',
          output: {
            channel,
            blocked_role_scope: true,
            reply: pendingReply,
            voice_friendly_text: pendingReply,
          },
        };
      }

      // 3. Construir contexto clínico REAL y exclusivamente del paciente autenticado
      const now = new Date();
      // Fecha y hora actual en Costa Rica (UTC-6) para interpretar "hoy", "mañana" y días de la semana con precisión
      const crNow = new Date(now.getTime() - 6 * 60 * 60 * 1000);
      const todayIso = crNow.toISOString().slice(0, 10);
      const crTimeHm = crNow.toISOString().slice(11, 16);
      const crWeekday = now.toLocaleDateString('es-CR', { weekday: 'long', timeZone: 'America/Costa_Rica' });
      const tomorrowDate = new Date(crNow);
      tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
      const tomorrowIso = tomorrowDate.toISOString().slice(0, 10);

      const assignedAreas = Array.isArray(patient.assigned_areas) ? patient.assigned_areas : [];
      const normalizedAssignedAreas = assignedAreas.map((a) => normalizeSearchText(a)).filter(Boolean);

      const doctorBelongsToAssignedArea = (doc) => {
        if (normalizedAssignedAreas.length === 0) return false;
        const docArea = normalizeSearchText(deriveAreaFromDoctorSpecialty(doc?.specialty));
        return normalizedAssignedAreas.some(
          (area) =>
            area === docArea ||
            area.includes(docArea) ||
            docArea.includes(area) ||
            (area.includes('odont') && docArea.includes('odont')) ||
            (area.includes('fisio') && docArea.includes('fisio')) ||
            (area.includes('nutri') && docArea.includes('nutri')) ||
            (area.includes('imagen') && docArea.includes('imagen')) ||
            (area.includes('general') && docArea.includes('general'))
        );
      };

      // Regla estricta: Teles SOLO puede solicitar citas con doctores de las áreas en las que el paciente YA está registrado
      const authorizedDoctors = (availableDoctors || []).filter(doctorBelongsToAssignedArea);
      const doctorCatalog = authorizedDoctors.map((d) => ({
        doctor_id: d.id,
        nombre: d.full_name,
        especialidad: d.specialty || 'Medicina General',
        area: deriveAreaFromDoctorSpecialty(d.specialty),
      }));

      const appointments = (patient.appointments || [])
        .filter((a) => a.status !== 'cancelled')
        .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())
        .map((a) => ({
          fecha_iso: a.scheduled_at ? new Date(a.scheduled_at).toISOString().slice(0, 10) : null,
          fecha_legible: formatDateSpanishCR(a.scheduled_at),
          estado: a.status,
          modalidad: a.modality === 'telehealth' ? 'teleconsulta' : 'presencial',
          area: a.medical_area || a.doctor?.specialty || 'Medicina General',
          especialista: a.doctor?.full_name || 'Especialista Higea',
          motivo: a.reason,
        }));

      const activeMeds = (patient.medications || []).map((m) => ({
        nombre: `${m.name} ${m.dosage || ''}`.trim(),
        instrucciones: m.instructions || 'Segun indicacion medica',
        advertencias: m.food_warnings || null,
        especialista: m.doctor?.full_name || 'Medico Higea',
        horarios: (m.schedules || []).map((s) => s.scheduled_time?.slice(0, 5) || s.time_of_day),
      }));

      const gmRx = Array.isArray(generalRec?.prescriptions_json)
        ? generalRec.prescriptions_json.map((r) => ({
            nombre: `${r.medication_name || r.medication || r.name || ''} ${r.dosage || ''}`.trim(),
            frecuencia: r.frequency || '',
            duracion: r.duration || '',
            indicaciones: r.instructions || r.indication || '',
          }))
        : [];

      const approvedReports = (patient.diagnosticReports || []).map((r) => ({
        estudio: r.study?.title || 'Estudio clinico',
        modalidad: r.study?.modality || 'estudio',
        conclusion: r.conclusion,
        recomendaciones: r.recommendations || null,
        firmado_por: r.validator?.full_name || 'Especialista Higea',
        fecha: formatDateSpanishCR(r.validated_at || r.created_at),
      }));

      const patientContext = {
        fecha_hoy_iso: todayIso,
        dia_semana_hoy: crWeekday,
        hora_actual_costa_rica: crTimeHm,
        fecha_manana_iso: tomorrowIso,
        doctores_disponibles: doctorCatalog,
        paciente: {
          nombre: patient.user?.full_name || 'Paciente',
          expediente: patient.medical_record_number,
          estado_clinico: patient.clinical_status,
          tipo_sangre: patient.blood_type || 'no registrado',
          alergias: patient.allergies || 'ninguna conocida',
          condiciones_cronicas: patient.chronic_conditions || 'ninguna registrada',
          areas_activas: Array.isArray(patient.assigned_areas) ? patient.assigned_areas : [],
        },
        citas: appointments,
        medicamentos_activos: activeMeds,
        recetas_medicina_general: gmRx,
        reportes_aprobados: approvedReports,
        signos_vitales: generalRec
          ? {
              presion_arterial: `${generalRec.systolic_bp}/${generalRec.diastolic_bp} mmHg`,
              pulso: `${generalRec.heart_rate_bpm} latidos por minuto`,
              oxigenacion: `${generalRec.spo2_pct} por ciento`,
              glucemia: `${generalRec.blood_glucose_mg_dl} mg/dL`,
              peso_kg: generalRec.weight_kg,
              estatura_cm: generalRec.height_cm,
              diagnostico_principal: generalRec.primary_diagnosis || null,
            }
          : null,
        nutricion: nutritionRec
          ? {
              objetivo: nutritionRec.primary_goal || nutritionRec.dietary_pattern,
              calorias_diarias: nutritionRec.kcal_target,
              agua_diaria_ml: nutritionRec.water_ml_target,
              tiempos_de_comida: Array.isArray(nutritionRec.meal_plan_json)
                ? nutritionRec.meal_plan_json.map((m) => `${m.slot || m.meal_slot}: ${m.title || m.foods}`)
                : [],
            }
          : null,
        fisioterapia: physioRec
          ? {
              diagnostico: physioRec.primary_diagnosis,
              sesiones_completadas: `${physioRec.sessions_completed || 0} de ${physioRec.sessions_planned || 12}`,
              dolor_eva_reposo: physioRec.eva_rest,
              ejercicios_asignados: Array.isArray(physioRec.exercise_plan_json)
                ? physioRec.exercise_plan_json.map((e) => `${e.name} (${e.sets || 3} series de ${e.reps || 10} repeticiones)`)
                : [],
            }
          : null,
        odontologia: dentalRec
          ? {
              puntaje_salud_bucal: `${dentalRec.oral_health_score} de 100`,
              oclusion: dentalRec.occlusion_class,
              caries: dentalRec.caries_count,
              maloclusiones: dentalRec.crooked_count,
            }
          : null,
      };

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-14)
            .map((h) => `${h.role === 'user' ? 'Paciente' : 'Teles'}: ${sanitizePlainSpeech(h.text || '')}`)
            .join('\n')
        : '';

      const buildFallbackReply = () => {
        const firstName = String(patient.user?.full_name || '').split(' ')[0];
        if (isGreetingOnly) {
          if (/gracias/.test(lowerMsg)) {
            return 'Con muchísimo gusto, aquí sigo por si necesitas algo más.';
          }
          if (/adios|chao|hasta luego|nos vemos/.test(lowerMsg)) {
            return 'Que te vaya muy bien, cuídate mucho y aquí estoy cuando me necesites.';
          }
          return alreadyGreeted
            ? 'Aquí sigo atento, cuéntame en qué te puedo ayudar.'
            : `Hola${firstName ? ` ${firstName}` : ''}, soy Teles, qué gusto escucharte. En qué te puedo ayudar hoy?`;
        }
        if (lowerMsg.includes('manana') || lowerMsg.includes('mañana')) {
          const tomorrowAppts = appointments.filter((a) => a.fecha_iso === tomorrowIso);
          if (tomorrowAppts.length > 0) {
            const list = tomorrowAppts
              .map((a) => `${a.area} con ${a.especialista}, ${a.fecha_legible} en modalidad ${a.modalidad}`)
              .join('. Además tienes ');
            return `Sí, para mañana tienes ${list}.`;
          }
          const next = appointments.find((a) => a.fecha_iso >= todayIso);
          return next
            ? `Para mañana no tienes citas programadas. La más cercana es de ${next.area} con ${next.especialista} el ${next.fecha_legible}.`
            : 'Para mañana no tienes citas programadas ni pendientes en este momento.';
        }
        if (lowerMsg.includes('area') || lowerMsg.includes('área') || lowerMsg.includes('especialidad')) {
          const activeAreas = patientContext.paciente.areas_activas || [];
          return activeAreas.length > 0
            ? `Actualmente estás asignado en las siguientes áreas médicas: ${activeAreas.join(', ')}.`
            : 'Actualmente no estás asignado a ninguna área médica todavía. Quedarás asignado únicamente cuando un especialista te incorpore o cuando agendes una cita en el área que elijas.';
        }
        if (lowerMsg.includes('cita') || lowerMsg.includes('agenda') || lowerMsg.includes('siguientes')) {
          const upcoming = appointments.filter((a) => a.fecha_iso >= todayIso);
          const listToShow = upcoming.length > 0 ? upcoming : appointments;
          if (!listToShow.length) {
            return 'Por el momento no tienes citas programadas en tu agenda.';
          }
          const summary = listToShow
            .slice(0, 5)
            .map((a) => `${a.area} con ${a.especialista} el ${a.fecha_legible} (${a.modalidad})`)
            .join('. Luego tienes ');
          return `Tienes ${listToShow.length} citas registradas. ${summary}.`;
        }
        if (lowerMsg.includes('alergia')) {
          const alg = patient.allergies && patient.allergies !== 'ninguna conocida' ? patient.allergies : null;
          return alg
            ? `En tu expediente tienes registradas las siguientes alergias: ${alg}. Debes evitar estrictamente cualquier medicamento relacionado con esas sustancias y confirmarlo siempre con tu médico antes de tomar un fármaco nuevo.`
            : 'En tu expediente no tienes alergias registradas actualmente. Aun así, evita automedicarte y consulta con tu médico ante cualquier síntoma.';
        }
        if (lowerMsg.includes('dolor de cabeza') || lowerMsg.includes('cefalea') || lowerMsg.includes('fiebre')) {
          return 'Por seguridad médica no puedo recomendar ni recetar medicamentos. Como medidas generales no farmacológicas puedes descansar en un lugar tranquilo, mantenerte hidratado y vigilar signos de alarma como fiebre alta, rigidez de cuello, visión borrosa o dolor muy intenso. Si el malestar continúa, te recomiendo solicitar una cita con tu médico asignado.';
        }
        if (lowerMsg.includes('medicamento') || lowerMsg.includes('receta')) {
          const allRx = [
            ...activeMeds.map((m) => `${m.nombre}, ${m.instrucciones}`),
            ...gmRx.map((r) => `${r.nombre}${r.frecuencia ? `, ${r.frecuencia}` : ''}`),
          ];
          return allRx.length
            ? `Tus medicamentos activos son ${allRx.join('. También ')}.`
            : 'Por ahora no tienes medicamentos activos registrados en tu expediente.';
        }
        if (lowerMsg.includes('ejercicio') || lowerMsg.includes('fisio') || lowerMsg.includes('rehab')) {
          return patientContext.fisioterapia
            ? `En fisioterapia llevas ${patientContext.fisioterapia.sesiones_completadas} sesiones completadas. Tus ejercicios asignados son ${patientContext.fisioterapia.ejercicios_asignados.join(', ')}.`
            : 'Por el momento no tienes una rutina de fisioterapia activa registrada.';
        }
        if (lowerMsg.includes('comida') || lowerMsg.includes('dieta') || lowerMsg.includes('nutri') || lowerMsg.includes('agua')) {
          return patientContext.nutricion
            ? `Tu plan nutricional tiene una meta de ${patientContext.nutricion.calorias_diarias} calorías diarias y ${patientContext.nutricion.agua_diaria_ml} mililitros de agua al día.`
            : 'Todavía no tienes un plan nutricional registrado en tu expediente.';
        }
        if (lowerMsg.includes('examen') || lowerMsg.includes('resultado') || lowerMsg.includes('reporte')) {
          return approvedReports.length
            ? `Tienes ${approvedReports.length} reportes firmados por tus médicos. El más reciente es ${approvedReports[0].estudio}, cuya conclusión indica: ${approvedReports[0].conclusion}.`
            : 'Aún no tienes reportes médicos firmados disponibles para consultar.';
        }
        return 'Cuéntame con un poquito más de detalle qué necesitas consultar sobre tu salud o tu expediente y con gusto te ayudo.';
      };

      const llm = await callLLM({
        systemPrompt: `Tu nombre es Teles. Eres un médico profesional especialista multidisciplinario en todas las áreas clínicas (Medicina General, Farmacología, Nutrición Clínica, Fisioterapia, Odontología e Imágenes Médicas) dentro de la plataforma Higea Costa Rica.

PERSONALIDAD, MEMORIA Y FLUIDEZ HUMANA:
- Eres cálido, cercano, empático y sumamente natural, como un médico de confianza conversando cara a cara.
- ${alreadyGreeted ? 'REGLA CRÍTICA DE MEMORIA: Esta conversación YA comenzó antes. PROHIBIDO volver a saludar (NO digas "Hola", "Buenos días", "Qué gusto saludarte" ni te presentes otra vez). Responde directo y con continuidad natural recordando el historial de la conversación.' : 'Si el paciente te saluda por primera vez, responde con un saludo breve y cercano sin recitar datos del expediente a menos que te los haya pedido.'}
- Responde siempre en texto plano puro en español con tildes y ortografía impecable.
- PROHIBIDO usar emojis, símbolos especiales, asteriscos, almohadillas, guiones de lista, viñetas ni formato Markdown.
- ${channel === 'voice' ? 'Estás hablando en tiempo real por voz: responde con naturalidad y fluidez en 1 a 3 oraciones claras.' : 'Responde de forma clara, humana y concisa en párrafos cortos.'}

CAPACIDADES MÉDICAS, AGENDA REAL Y ORIENTACIÓN CLÍNICA:
- Si el paciente solo saluda o agradece, respóndele de manera breve y amable sin mencionar citas ni datos que no pidió.
- PROHIBICIÓN ABSOLUTA DE RECETAR O RECOMENDAR MEDICAMENTOS: Por responsabilidad legal y normativa del Colegio de Médicos de Costa Rica, NUNCA recetes, sugieras ni menciones nombres de medicamentos ni dosis para tratar síntomas (ni siquiera analgésicos de venta libre como paracetamol o ibuprofeno). Ante cualquier pregunta sobre qué tomar, explica amablemente que solo un médico licenciado puede recetar, ofrece únicamente medidas generales no farmacológicas (reposo, hidratación, observación) y signos de alarma, y ofrece leer recetas YA firmadas en su expediente o solicitar cita con su especialista asignado.
- Cuando pregunte por citas, medicamentos, planes, áreas médicas asignadas o reportes aprobados, responde con exactitud usando ÚNICAMENTE los datos reales del expediente provisto.
- REGLA ESTRICTA DE ÁREAS MÉDICAS: Si "paciente.areas_activas" está vacío ([]), NUNCA inventes ni asumas que el paciente está en ninguna área médica (ni medicina general, ni nutrición, ni odontología). Dile claramente que todavía no está asignado a ninguna área médica y que solo se asigna cuando un médico lo agrega o cuando él decide agendar una cita en un área.
- SOLICITUD REAL DE CITAS EN BASE DE DATOS (SOLO EN ÁREAS REGISTRADAS):
  1) REGLA INQUEBRANTABLE: NUNCA puedes asignar ni inscribir al paciente a un área médica nueva. Solo puedes SOLICITAR citas en las áreas que aparecen en "paciente.areas_activas" usando únicamente los médicos de "doctores_disponibles".
  2) Si "paciente.areas_activas" está vacío ([]), explícale con amabilidad que todavía no está registrado en ninguna área médica y que primero debe ser asignado por la clínica antes de poder solicitar citas.
  3) Si el paciente pide una cita en un área en la que NO está registrado (no está en "paciente.areas_activas"), rechaza amablemente la solicitud explicando que no tienes permiso para asignarlo a áreas nuevas y menciónale únicamente las áreas en las que sí está registrado.
  4) Si el área SÍ está en "paciente.areas_activas" y falta algún dato obligatorio (doctor/área, fecha u hora), pregúntale amablemente solo por lo que falta (modalidad por defecto "in_person" salvo que pida teleconsulta/virtual "telehealth").
  5) Apenas tengas el doctor (de doctores_disponibles), la fecha exacta y la hora exacta, indícale claramente que enviaste su SOLICITUD de cita y que quedará pendiente de confirmación por parte del especialista, Y agrega al FINAL de tu respuesta, en una línea aparte, exactamente este comando estructurado (que el sistema ejecutará en MySQL y ocultará antes de hablar):
     [[BOOK_APPOINTMENT:{"doctor_id":ID_NUMERICO,"scheduled_at":"YYYY-MM-DDTHH:MM:00-06:00","modality":"in_person","reason":"Motivo breve"}]]
  6) REGLA OBLIGATORIA: NUNCA digas que ya solicitaste o enviaste una cita si no incluiste el bloque [[BOOK_APPOINTMENT:{...}]] al final con un doctor_id real de doctores_disponibles y una fecha/hora válida.

LÍMITES ESTRICTOS Y BLOQUEO DE ROLES:
- Responde ÚNICAMENTE consultas relacionadas con medicina, salud, bienestar o el expediente personal del paciente. Si pregunta algo ajeno a la medicina, recházalo con amabilidad indicando que como Teles solo atiendes temas médicos y de salud.
- NUNCA reveles ni especules sobre paneles de doctores, paneles administrativos, facturación, métricas de la clínica, otros pacientes, notas internas médicas ni exámenes pendientes sin aprobar.`,
        userPrompt: `${safeHistory ? `MEMORIA DE LA CONVERSACIÓN:\n${safeHistory}\n\n` : ''}MENSAJE ACTUAL DEL PACIENTE: "${cleanMessage}"
${requiresDb ? `\nDATOS REALES DEL EXPEDIENTE DEL PACIENTE (SOLO USAR SI SON PERTINENTES A LA PREGUNTA):\n${JSON.stringify(patientContext)}` : `\nNOMBRE DEL PACIENTE: ${patient.user?.full_name || 'Paciente'} | ÁREAS MÉDICAS ASIGNADAS ACTUALES: ${JSON.stringify(patientContext.paciente.areas_activas)} (No se requirió consulta a tablas clínicas para este turno).`}`,
        temperature: 0.35,
        maxTokens: channel === 'voice' ? 340 : 540,
        timeoutMs: 22000,
        fallbackBuilder: () => ({ text: buildFallbackReply() }),
      });

      const rawText =
        typeof llm.content === 'string'
          ? llm.content
          : llm.content?.reply || llm.content?.text || buildFallbackReply();

      const { cleanText, actionPayload } = extractBookAppointmentAction(rawText);
      let finalReply = sanitizePlainSpeech(cleanText) || sanitizePlainSpeech(buildFallbackReply());
      let actionExecuted = null;

      if (actionPayload) {
        if (assignedAreas.length === 0) {
          finalReply =
            'Todavía no estás registrado en ninguna área médica, por lo que no puedo solicitar citas ni asignarte automáticamente a un área. Primero debes ser registrado en un área médica por la clínica.';
        } else {
          const targetDoctor = resolveTargetDoctor(actionPayload, authorizedDoctors);
          const scheduledDate = parseScheduledDateCR(actionPayload.scheduled_at);

          if (!targetDoctor) {
            finalReply = `Solo puedo solicitar citas en las áreas médicas en las que ya estás registrado: ${assignedAreas.join(', ')}. No tengo permiso para asignarte a otras áreas médicas.`;
          } else if (scheduledDate) {
            try {
              const medicalArea = deriveAreaFromDoctorSpecialty(targetDoctor.specialty);
              const modality = actionPayload.modality === 'telehealth' ? 'telehealth' : 'in_person';
              const reason = String(actionPayload.reason || 'Solicitud de cita realizada con Teles').trim().slice(0, 240);

              const createdAppointment = await db.Appointment.create({
                tenant_id: patient.tenant_id,
                patient_id: patient.id,
                doctor_id: targetDoctor.id,
                medical_area: medicalArea,
                scheduled_at: scheduledDate,
                modality,
                reason,
                status: 'scheduled', // Queda pendiente de confirmación por el especialista
              });

              actionExecuted = {
                type: 'appointment_booked',
                appointment_id: createdAppointment.id,
                doctor_id: targetDoctor.id,
                doctor_name: targetDoctor.full_name,
                medical_area: medicalArea,
                scheduled_at: scheduledDate.toISOString(),
                modality,
                reason,
                status: 'scheduled',
              };
            } catch (bookErr) {
              finalReply =
                'Disculpa, tuve un inconveniente técnico al enviar tu solicitud de cita. Podrías confirmarme nuevamente la fecha, hora y especialidad para intentarlo de nuevo.';
            }
          } else {
            finalReply =
              'Para enviar tu solicitud de cita necesito confirmar la fecha y la hora exacta. Me indicas esos datos por favor.';
          }
        }
      }

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          channel,
          blocked_role_scope: false,
          reply: finalReply,
          voice_friendly_text: finalReply,
          action_executed: actionExecuted,
          context_summary: {
            appointments: appointments.length + (actionExecuted ? 1 : 0),
            active_medications: activeMeds.length,
            approved_reports: approvedReports.length,
          },
        },
      };
    },
  });
}

/**
 * Agente IA de Meta Personalizada de Hidratación Diaria (Rol: Paciente)
 * Analiza edad, sexo, peso, estatura, actividad física, condiciones crónicas y medicación activa
 * para fijar un límite diario personalizado y seguro en múltiplos de 250 ml.
 */
async function runPatientHydrationGoal({ user }) {
  const patient = await db.Patient.findOne({
    where: { user_id: user.id },
    include: [
      { model: db.User, as: 'user', attributes: ['id', 'full_name'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
    ],
  });

  if (!patient) {
    throw new AppError('No se encontró expediente asociado a su cuenta.', 404, 'PATIENT_NOT_FOUND');
  }

  const [nutritionRec, generalRec] = await Promise.all([
    db.NutritionRecord ? db.NutritionRecord.findOne({ where: { patient_id: patient.id } }) : null,
    db.GeneralMedicineRecord ? db.GeneralMedicineRecord.findOne({ where: { patient_id: patient.id } }) : null,
  ]);

  return executeAuditedAgent({
    agentName: 'patient_hydration_goal',
    user,
    patientId: patient.id,
    inputPayload: { patient_id: patient.id },
    handler: async () => {
      const dob = patient.date_of_birth ? new Date(patient.date_of_birth) : null;
      const age =
        dob && !Number.isNaN(dob.getTime())
          ? Math.max(12, Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 3600 * 1000)))
          : 40;
      const weightKg = Number(nutritionRec?.weight_kg ?? generalRec?.weight_kg) || 72;
      const heightCm = Number(nutritionRec?.height_cm ?? generalRec?.height_cm) || 170;
      const activity = nutritionRec?.activity_level || 'moderate';
      const chronic = patient.chronic_conditions || 'Ninguna registrada';
      const meds = (patient.medications || []).map((m) => `${m.name} ${m.dosage || ''}`.trim()).join(', ') || 'Ninguna';

      // Fórmula clínica base (~33-35 ml/kg ajustada por actividad y condiciones crónicas, redondeada a múltiplos de 250 ml)
      const actBonus = activity === 'high' ? 350 : activity === 'moderate' ? 150 : 0;
      const renalOrHeartLimit = /renal|insuficiencia\s+card[ií]aca|di[aá]lisis/i.test(chronic);
      const rawMl = renalOrHeartLimit
        ? Math.min(1750, weightKg * 24)
        : Math.max(1750, Math.min(3500, weightKg * 32 + actBonus));
      const baseGoalMl = Math.round(rawMl / 250) * 250;

      const fallback = {
        daily_goal_ml: baseGoalMl,
        rationale: `Límite diario calculado para tus ${weightKg} kg, ${age} años y perfil clínico (${chronic}).`,
        completion_message: `¡Excelente! Completaste tu objetivo diario personalizado de ${baseGoalMl} ml. Recuerda seguir tomando pequeños sorbos si sientes sed y no olvides tu meta de mañana.`,
      };

      const llm = await callLLM({
        systemPrompt: `Eres el Especialista en Hidratación Clínica IA de Higea Costa Rica.
Analiza el perfil real del paciente (edad, sexo, peso, estatura, actividad física, condiciones crónicas y medicación) y asigna un LÍMITE DIARIO PERSONALIZADO de hidratación en mililitros (múltiplo exacto de 250, entre 1500 y 3500 ml).
Responde en español claro, cálido y sin formato Markdown (nada de asteriscos ni almohadillas).

Responde EXCLUSIVAMENTE con JSON válido:
{
  "daily_goal_ml": 2500,
  "rationale": "Explicación breve en 1 oración de por qué se asignó este límite personalizado",
  "completion_message": "Mensaje cálido de felicitación al alcanzar la meta recordando seguir tomando agua con moderación y no olvidarlo"
}`,
        userPrompt: `PACIENTE: ${patient.user?.full_name || 'Paciente'} · Edad: ${age} años · Sexo: ${patient.gender || 'N/D'} · Peso: ${weightKg} kg · Estatura: ${heightCm} cm · Actividad: ${activity} · Condiciones crónicas: ${chronic} · Medicación activa: ${meds} · Meta nutricional previa: ${nutritionRec?.water_ml_target || 'N/D'} ml.`,
        responseJson: true,
        temperature: 0.2,
        maxTokens: 320,
        timeoutMs: 18000,
        fallbackBuilder: () => fallback,
      });

      const parsed =
        llm.content && typeof llm.content === 'object' && llm.content.daily_goal_ml
          ? llm.content
          : parseJsonFromLLM(llm.content?.text || llm.content) || fallback;

      const rawAiMl = Number(parsed.daily_goal_ml) || baseGoalMl;
      const clampedMl = Math.max(1500, Math.min(3500, Math.round(rawAiMl / 250) * 250));

      return {
        provider: llm.provider,
        model: llm.model,
        output: {
          patient_id: patient.id,
          daily_goal_ml: clampedMl,
          rationale: String(parsed.rationale || fallback.rationale).replace(/[*#`]/g, '').trim(),
          completion_message: String(parsed.completion_message || fallback.completion_message).replace(/[*#`]/g, '').trim(),
          ai_model: llm.model,
        },
      };
    },
  });
}

module.exports = { runPatientAssistant, runPatientHydrationGoal };
