'use strict';

const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const { AppError } = require('../middlewares/error.middleware');

let checkinTableReady = false;
async function ensureCheckinTable() {
  if (checkinTableReady || !db.PatientCheckin) return;
  await db.PatientCheckin.sync();
  checkinTableReady = true;
}

let legalConsentTableReady = false;
async function ensureLegalConsentTable() {
  if (legalConsentTableReady || !db.PatientLegalConsent) return;
  await db.PatientLegalConsent.sync();
  legalConsentTableReady = true;
}

const LEGAL_CONSENT_CATALOG = {
  emergency_ice_card: {
    title: 'Tarjeta Médica de Emergencia + Código QR Público (ICE)',
    legal_basis: 'Ley N.º 8968 de Protección de la Persona frente al Tratamiento de sus Datos Personales (Arts. 5, 9 y 10) — Consentimiento expreso para datos sensibles de emergencia.',
    default_accepted: false,
  },
  clinical_interoperability: {
    title: 'Interoperabilidad y Compartición de Expediente entre Especialistas',
    legal_basis: 'Ley General de Salud N.º 5395 y Reglamento del Expediente Digital Único en Salud (EDUS) — Intercambio clínico entre médicos tratantes de Higea.',
    default_accepted: true,
  },
  ai_clinical_support: {
    title: 'Asistencia Clínica con Inteligencia Artificial (Teles y Escáner IA)',
    legal_basis: 'Ley N.º 8968 (Art. 5) — Autorización de procesamiento automatizado de apoyo clínico bajo supervisión médica humana.',
    default_accepted: true,
  },
  medical_notifications: {
    title: 'Alertas Clínicas, Recordatorios y Seguimiento de Adherencia',
    legal_basis: 'Ley N.º 8968 — Notificaciones operativas de citas, medicación y alertas al equipo médico tratante.',
    default_accepted: true,
  },
};

function signEmergencyToken(patient) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Configuración de seguridad JWT_SECRET incompleta en el servidor.', 500, 'CONFIG_ERROR');
  }
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`ice:${patient.id}:${patient.medical_record_number}`)
    .digest('hex')
    .slice(0, 20);
  return `${patient.id}-${sig}`;
}

function evaluateCheckinAlert({ adherencePct, painLevel, symptoms = [] }) {
  const normalized = symptoms.map((s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  );
  const redFlags = normalized.filter((s) =>
    /dolor de pecho|falta de aire|desmayo|mareo intenso|fiebre alta|sangrado|palpitaciones|presion alta/.test(s)
  );
  if (redFlags.length > 0 || Number(painLevel) >= 8) {
    return {
      alert_level: 'urgent',
      alert_summary:
        redFlags.length > 0
          ? `Bandera roja reportada por paciente: ${symptoms.join(', ')}.`
          : `Dolor severo reportado hoy (EVA ${painLevel}/10).`,
    };
  }
  if (Number(adherencePct) < 60 || Number(painLevel) >= 5 || normalized.length >= 2) {
    const reasons = [];
    if (Number(adherencePct) < 60) reasons.push(`adherencia baja (${adherencePct}%)`);
    if (Number(painLevel) >= 5) reasons.push(`dolor moderado (EVA ${painLevel}/10)`);
    if (normalized.length >= 2) reasons.push(`${normalized.length} síntomas activos`);
    return {
      alert_level: 'watch',
      alert_summary: `Seguimiento sugerido: ${reasons.join(', ')}.`,
    };
  }
  return { alert_level: 'none', alert_summary: null };
}

async function findOwnPatient(userId) {
  const patient = await db.Patient.findOne({ where: { user_id: userId } });
  if (!patient) {
    throw new AppError('No se encontró expediente clínico asociado a este usuario.', 404, 'PATIENT_NOT_FOUND');
  }
  return patient;
}

async function getPatientOverview(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);

    const [
      approvedReports,
      studiesCount,
      medications,
      appointments,
      generalRec,
      nutritionRec,
      physioRec,
      dentalRec,
    ] = await Promise.all([
      db.DiagnosticReport.findAll({
        where: { patient_id: patient.id, status: 'approved' }, // Regla crítica RF-07 / RF-10
        include: [
          { model: db.DiagnosticStudy, as: 'study', attributes: ['id', 'title', 'modality', 'performed_at', 'metadata'] },
          { model: db.User, as: 'validator', attributes: ['id', 'full_name', 'specialty'] },
        ],
      }),
      db.DiagnosticStudy ? db.DiagnosticStudy.count({ where: { patient_id: patient.id } }) : Promise.resolve(0),
      db.Medication.findAll({
        where: { patient_id: patient.id, status: 'active' },
        include: [
          { model: db.MedicationSchedule, as: 'schedules' },
          { model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] },
        ],
        order: [['start_date', 'DESC']],
      }),
      db.Appointment.findAll({
        where: { patient_id: patient.id },
        include: [{ model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] }],
        order: [['scheduled_at', 'ASC']],
      }),
      db.GeneralMedicineRecord
        ? db.GeneralMedicineRecord.findOne({ where: { patient_id: patient.id } })
        : Promise.resolve(null),
      db.NutritionRecord
        ? db.NutritionRecord.findOne({ where: { patient_id: patient.id } })
        : Promise.resolve(null),
      db.PhysioRecord
        ? db.PhysioRecord.findOne({ where: { patient_id: patient.id } })
        : Promise.resolve(null),
      db.DentalRecord
        ? db.DentalRecord.findOne({ where: { patient_id: patient.id } })
        : Promise.resolve(null),
    ]);

    const rawGmPrescriptions = Array.isArray(generalRec?.prescriptions_json) ? generalRec.prescriptions_json : [];
    const gmPrescriptions = rawGmPrescriptions
      .map((rx) => {
        const resolvedName = String(rx?.medication_name || rx?.medication || rx?.name || '').trim();
        const resolvedIndication = String(rx?.indication || rx?.instructions || '').trim();
        return {
          ...rx,
          name: resolvedName,
          medication_name: resolvedName,
          medication: resolvedName,
          indication: resolvedIndication,
          instructions: resolvedIndication,
        };
      })
      .filter((rx) => Boolean(rx.name));
    const gmLabOrders = Array.isArray(generalRec?.lab_orders_json) ? generalRec.lab_orders_json : [];

    return res.status(200).json({
      success: true,
      data: {
        patient,
        approved_reports: approvedReports,
        active_medications: medications,
        appointments,
        general_vitals: generalRec
          ? {
              systolic_bp: generalRec.systolic_bp,
              diastolic_bp: generalRec.diastolic_bp,
              heart_rate_bpm: generalRec.heart_rate_bpm,
              respiratory_rate: generalRec.respiratory_rate,
              spo2_pct: generalRec.spo2_pct,
              blood_glucose_mg_dl: generalRec.blood_glucose_mg_dl,
              weight_kg: generalRec.weight_kg,
              height_cm: generalRec.height_cm,
              temperature_c: generalRec.temperature_c,
              primary_diagnosis: generalRec.primary_diagnosis,
              cie10_code: generalRec.cie10_code,
              cardiovascular_risk_pct: generalRec.cardiovascular_risk_pct,
              prescriptions: gmPrescriptions,
              lab_orders_count: gmLabOrders.length,
              vitals_history: Array.isArray(generalRec.vitals_history_json) ? generalRec.vitals_history_json : [],
              updated_at: generalRec.updated_at || generalRec.updatedAt,
            }
          : null,
        nutrition_summary: nutritionRec
          ? {
              kcal_target: nutritionRec.kcal_target,
              protein_g: nutritionRec.protein_g,
              carbs_g: nutritionRec.carbs_g,
              fat_g: nutritionRec.fat_g,
              fiber_g: nutritionRec.fiber_g,
              weight_kg: nutritionRec.weight_kg,
              body_fat_pct: nutritionRec.body_fat_pct,
              muscle_mass_pct: nutritionRec.muscle_mass_pct,
              water_ml_target: nutritionRec.water_ml_target,
              primary_goal: nutritionRec.primary_goal,
              dietary_pattern: nutritionRec.dietary_pattern,
              clinical_precautions: nutritionRec.clinical_precautions,
              meal_plan: Array.isArray(nutritionRec.meal_plan_json) ? nutritionRec.meal_plan_json : [],
              anthropometry_history: Array.isArray(nutritionRec.anthropometry_history_json)
                ? nutritionRec.anthropometry_history_json
                : [],
              updated_at: nutritionRec.updated_at || nutritionRec.updatedAt,
            }
          : null,
        physio_summary: physioRec
          ? {
              primary_diagnosis: physioRec.primary_diagnosis,
              affected_side: physioRec.affected_side,
              eva_rest: physioRec.eva_rest,
              eva_load: physioRec.eva_load,
              sessions_completed: physioRec.sessions_completed,
              sessions_planned: physioRec.sessions_planned,
              precautions: physioRec.precautions,
              pain_zones_count: Array.isArray(physioRec.pain_zones_json) ? physioRec.pain_zones_json.length : 0,
              exercise_count: Array.isArray(physioRec.exercise_plan_json) ? physioRec.exercise_plan_json.length : 0,
              exercise_plan: Array.isArray(physioRec.exercise_plan_json) ? physioRec.exercise_plan_json : [],
              rom_records: Array.isArray(physioRec.rom_records_json) ? physioRec.rom_records_json : [],
              updated_at: physioRec.updated_at || physioRec.updatedAt,
            }
          : null,
        dental_summary: dentalRec
          ? {
              oral_health_score: dentalRec.oral_health_score,
              occlusion_class: dentalRec.occlusion_class,
              caries_count: dentalRec.caries_count,
              missing_count: dentalRec.missing_count,
              crooked_count: dentalRec.crooked_count,
              ai_summary: dentalRec.ai_summary || null,
              clinical_notes: dentalRec.clinical_notes || null,
              teeth_json: Array.isArray(dentalRec.teeth_json) ? dentalRec.teeth_json : [],
              treatment_plan: dentalRec.treatment_plan_json || null,
              updated_at: dentalRec.updated_at || dentalRec.updatedAt,
            }
          : null,
        imaging_summary: {
          studies_count: Number(studiesCount) || 0,
          approved_reports_count: approvedReports.length,
        },
        synced_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getApprovedReports(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const reports = await db.DiagnosticReport.findAll({
      where: { patient_id: patient.id, status: 'approved' },
      include: [
        { model: db.DiagnosticStudy, as: 'study', attributes: ['id', 'title', 'modality', 'file_url', 'performed_at', 'metadata'] },
        { model: db.User, as: 'validator', attributes: ['id', 'full_name', 'specialty', 'license_number'] },
      ],
    });
    const sortedReports = [...reports].sort(
      (a, b) => new Date(b.validated_at || b.created_at || 0).getTime() - new Date(a.validated_at || a.created_at || 0).getTime()
    );
    return res.status(200).json({ success: true, data: sortedReports });
  } catch (err) {
    return next(err);
  }
}

async function getMyMedications(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const medications = await db.Medication.findAll({
      where: { patient_id: patient.id },
      include: [
        { model: db.MedicationSchedule, as: 'schedules' },
        { model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] },
      ],
      order: [['status', 'ASC'], ['start_date', 'DESC']],
    });
    return res.status(200).json({ success: true, data: medications });
  } catch (err) {
    return next(err);
  }
}

async function getMyAppointments(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const appointments = await db.Appointment.findAll({
      where: { patient_id: patient.id },
      include: [{ model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] }],
      order: [['scheduled_at', 'ASC']],
    });
    return res.status(200).json({ success: true, data: appointments });
  } catch (err) {
    return next(err);
  }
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

function normalizeAreaText(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

async function getAuthorizedDoctorsForPatient(patient) {
  const assignedAreas = Array.isArray(patient.assigned_areas) ? patient.assigned_areas : [];
  const normalizedAreas = assignedAreas.map((a) => normalizeAreaText(a)).filter(Boolean);

  let assignedDoctorIds = new Set();
  if (db.DoctorPatient) {
    const links = await db.DoctorPatient.findAll({
      where: { patient_id: patient.id },
      attributes: ['doctor_id'],
    });
    assignedDoctorIds = new Set(links.map((l) => Number(l.doctor_id)).filter(Boolean));
  }

  if (assignedDoctorIds.size === 0 && normalizedAreas.length === 0) {
    return [];
  }

  const allDoctors = await db.User.findAll({
    where: {
      status: 'active',
      ...(patient.tenant_id ? { tenant_id: patient.tenant_id } : {}),
    },
    attributes: ['id', 'full_name', 'specialty', 'license_number'],
    include: [
      {
        model: db.Role,
        as: 'roles',
        where: { name: 'doctor' },
        attributes: [],
        through: { attributes: [] },
        required: true,
      },
    ],
    order: [['full_name', 'ASC']],
  });

  if (assignedDoctorIds.size > 0) {
    return allDoctors.filter((d) => assignedDoctorIds.has(Number(d.id)));
  }

  return allDoctors.filter((d) => {
    const docArea = normalizeAreaText(deriveAreaFromDoctorSpecialty(d.specialty));
    return normalizedAreas.some(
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
  });
}

async function requestAppointment(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const { doctor_id, scheduled_at, modality, reason } = req.body;

    const authorizedDoctors = await getAuthorizedDoctorsForPatient(patient);
    const targetDoctor = authorizedDoctors.find((d) => Number(d.id) === Number(doctor_id));

    if (!targetDoctor) {
      throw new AppError(
        'Solo puedes solicitar citas con los médicos especialistas que tienes asignados en tu expediente.',
        403,
        'DOCTOR_NOT_ASSIGNED'
      );
    }

    const medicalArea = deriveAreaFromDoctorSpecialty(targetDoctor.specialty);

    const appointment = await db.Appointment.create({
      tenant_id: patient.tenant_id,
      patient_id: patient.id,
      doctor_id: targetDoctor.id,
      medical_area: medicalArea,
      scheduled_at,
      modality: modality || 'in_person',
      reason: reason.trim(),
      status: 'scheduled', // Queda pendiente de confirmación por el especialista
    });

    return res.status(201).json({
      success: true,
      message: 'Solicitud de cita enviada. Queda pendiente de confirmación por el especialista.',
      data: appointment,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAvailableDoctors(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const doctors = await getAuthorizedDoctorsForPatient(patient);
    return res.status(200).json({ success: true, data: doctors });
  } catch (err) {
    return next(err);
  }
}

async function updateOwnAppointment(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const appointment = await db.Appointment.findByPk(req.params.id);
    if (!appointment || appointment.patient_id !== patient.id) {
      throw new AppError('Cita no encontrada o no pertenece a su expediente.', 404, 'APPOINTMENT_NOT_FOUND');
    }

    const { scheduled_at, modality, status } = req.body;
    await appointment.update({
      ...(scheduled_at !== undefined ? { scheduled_at } : {}),
      ...(modality !== undefined ? { modality } : {}),
      ...(status !== undefined ? { status } : {}),
    });

    return res.status(200).json({
      success: true,
      message: 'Cita actualizada correctamente.',
      data: appointment,
    });
  } catch (err) {
    return next(err);
  }
}

async function buildIcePayload(patient) {
  const [userRec, medications, generalRec] = await Promise.all([
    db.User.findByPk(patient.user_id, { attributes: ['id', 'full_name', 'cedula'] }),
    db.Medication.findAll({
      where: { patient_id: patient.id, status: 'active' },
      attributes: ['id', 'name', 'dosage'],
      order: [['start_date', 'DESC']],
    }),
    db.GeneralMedicineRecord
      ? db.GeneralMedicineRecord.findOne({
          where: { patient_id: patient.id },
          attributes: ['prescriptions_json'],
        })
      : Promise.resolve(null),
  ]);

  const seen = new Set();
  const activeMeds = [];
  medications.forEach((m) => {
    const key = String(m.name || '').toLowerCase().trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    activeMeds.push({ name: m.name, dosage: m.dosage || '' });
  });
  (Array.isArray(generalRec?.prescriptions_json) ? generalRec.prescriptions_json : []).forEach((rx) => {
    const name = rx.medication_name || rx.medication || rx.name;
    const key = String(name || '').toLowerCase().trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    activeMeds.push({ name, dosage: rx.dosage || '' });
  });

  const dob = patient.date_of_birth ? new Date(patient.date_of_birth) : null;
  const ageYears =
    dob && !Number.isNaN(dob.getTime())
      ? Math.max(0, Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000)))
      : null;

  return {
    medical_record_number: patient.medical_record_number,
    full_name: userRec?.full_name || 'Paciente Higea',
    age_years: ageYears,
    gender: patient.gender || 'unspecified',
    blood_type: patient.blood_type || 'No registrado',
    allergies: patient.allergies || 'Sin alergias conocidas',
    chronic_conditions: patient.chronic_conditions || 'Ninguna registrada',
    emergency_contact: patient.emergency_contact || 'No registrado',
    insurance_info: patient.insurance_info || null,
    clinical_status: patient.clinical_status || 'stable',
    active_medications: activeMeds,
    assigned_areas: Array.isArray(patient.assigned_areas) ? patient.assigned_areas : [],
    updated_at: new Date().toISOString(),
  };
}

async function getEmergencyCard(req, res, next) {
  try {
    await ensureLegalConsentTable();
    const patient = await findOwnPatient(req.user.id);
    const consent = await db.PatientLegalConsent.findOne({
      where: { patient_id: patient.id, consent_key: 'emergency_ice_card' },
    });
    const consented = Boolean(consent?.accepted);
    const card = await buildIcePayload(patient);

    if (!consented) {
      return res.status(200).json({
        success: true,
        data: {
          consented: false,
          consented_at: null,
          legal_basis: LEGAL_CONSENT_CATALOG.emergency_ice_card.legal_basis,
          token: null,
          share_path: null,
          card,
        },
      });
    }

    const token = signEmergencyToken(patient);
    return res.status(200).json({
      success: true,
      data: {
        consented: true,
        consented_at: consent.accepted_at,
        legal_basis: consent.legal_basis,
        token,
        share_path: `/emergency/${token}`,
        card,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getPublicEmergencyCard(req, res, next) {
  try {
    await ensureLegalConsentTable();
    const rawToken = String(req.params.token || '').trim();
    const [idStr, sig] = rawToken.split('-');
    const patientId = Number(idStr);
    if (!patientId || !sig || sig.length < 16) {
      throw new AppError('Código de emergencia inválido.', 404, 'INVALID_EMERGENCY_TOKEN');
    }

    const patient = await db.Patient.findByPk(patientId);
    if (!patient) {
      throw new AppError('Tarjeta de emergencia no encontrada.', 404, 'EMERGENCY_CARD_NOT_FOUND');
    }

    const expected = signEmergencyToken(patient);
    if (expected !== rawToken) {
      throw new AppError('Código de emergencia inválido o expirado.', 403, 'INVALID_EMERGENCY_SIGNATURE');
    }

    const consent = await db.PatientLegalConsent.findOne({
      where: { patient_id: patient.id, consent_key: 'emergency_ice_card', accepted: true },
    });
    if (!consent) {
      throw new AppError(
        'Esta tarjeta de emergencia se encuentra desactivada por decisión del paciente conforme a la Ley N.º 8968 de Costa Rica.',
        403,
        'ICE_CONSENT_REQUIRED'
      );
    }

    const card = await buildIcePayload(patient);
    return res.status(200).json({ success: true, data: card });
  } catch (err) {
    return next(err);
  }
}

async function getPatientLegalConsents(req, res, next) {
  try {
    await ensureLegalConsentTable();
    const patient = await findOwnPatient(req.user.id);
    const savedRows = await db.PatientLegalConsent.findAll({
      where: { patient_id: patient.id },
    });
    const byKey = new Map(savedRows.map((r) => [r.consent_key, r]));

    const items = Object.entries(LEGAL_CONSENT_CATALOG).map(([key, meta]) => {
      const row = byKey.get(key);
      return {
        consent_key: key,
        title: meta.title,
        legal_basis: meta.legal_basis,
        accepted: row ? Boolean(row.accepted) : meta.default_accepted,
        version: row?.version || '2026.1-CR',
        accepted_at: row?.accepted_at || null,
        revoked_at: row?.revoked_at || null,
      };
    });

    return res.status(200).json({ success: true, data: items });
  } catch (err) {
    return next(err);
  }
}

async function upsertPatientLegalConsent(req, res, next) {
  try {
    await ensureLegalConsentTable();
    const patient = await findOwnPatient(req.user.id);
    const consentKey = String(req.body.consent_key || '').trim();
    const accepted = Boolean(req.body.accepted);
    const meta = LEGAL_CONSENT_CATALOG[consentKey];
    if (!meta) {
      throw new AppError('Tipo de consentimiento legal no válido.', 400, 'INVALID_CONSENT_KEY');
    }

    const now = new Date();
    const existing = await db.PatientLegalConsent.findOne({
      where: { patient_id: patient.id, consent_key: consentKey },
    });

    const payload = {
      patient_id: patient.id,
      user_id: req.user.id,
      consent_key: consentKey,
      legal_basis: meta.legal_basis,
      accepted,
      version: '2026.1-CR',
      ip_address: req.ip || null,
      user_agent: String(req.get('user-agent') || '').slice(0, 250),
      accepted_at: accepted ? now : existing?.accepted_at || null,
      revoked_at: accepted ? null : now,
    };

    const record = existing ? await existing.update(payload) : await db.PatientLegalConsent.create(payload);

    return res.status(200).json({
      success: true,
      message: accepted
        ? `Consentimiento "${meta.title}" activado bajo Ley N.º 8968.`
        : `Consentimiento "${meta.title}" revocado correctamente.`,
      data: record,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyCheckins(req, res, next) {
  try {
    await ensureCheckinTable();
    const patient = await findOwnPatient(req.user.id);
    const today = new Date().toISOString().slice(0, 10);

    const history = await db.PatientCheckin.findAll({
      where: { patient_id: patient.id },
      order: [['checkin_date', 'DESC']],
      limit: 14,
    });

    const todayRec = history.find((r) => r.checkin_date === today) || null;

    // Calcular racha consecutiva de días con check-in
    let streak = 0;
    const dateSet = new Set(history.map((r) => r.checkin_date));
    const cursor = new Date();
    if (!dateSet.has(today)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    for (let i = 0; i < 14; i += 1) {
      const key = cursor.toISOString().slice(0, 10);
      if (dateSet.has(key)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        today: todayRec,
        streak_days: streak,
        history,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function upsertTodayCheckin(req, res, next) {
  try {
    await ensureCheckinTable();
    const patient = await findOwnPatient(req.user.id);
    const today = new Date().toISOString().slice(0, 10);

    const medsTaken = Array.isArray(req.body.meds_taken_ids) ? req.body.meds_taken_ids : [];
    const totalMeds = Math.max(0, Number(req.body.total_meds) || 0);
    const adherencePct =
      totalMeds > 0 ? Math.min(100, Math.round((medsTaken.length / totalMeds) * 100)) : 100;
    const painLevel = Math.max(0, Math.min(10, Number(req.body.pain_level) || 0));
    const energyLevel = Math.max(1, Math.min(5, Number(req.body.energy_level) || 4));
    const mood = String(req.body.mood || 'bien').slice(0, 40);
    const symptoms = Array.isArray(req.body.symptoms)
      ? req.body.symptoms.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 10)
      : [];
    const notes = req.body.notes ? String(req.body.notes).trim().slice(0, 800) : null;

    const { alert_level, alert_summary } = evaluateCheckinAlert({
      adherencePct,
      painLevel,
      symptoms,
    });

    const existing = await db.PatientCheckin.findOne({
      where: { patient_id: patient.id, checkin_date: today },
    });

    const payload = {
      patient_id: patient.id,
      checkin_date: today,
      meds_taken_json: medsTaken,
      total_meds: totalMeds,
      adherence_pct: adherencePct,
      pain_level: painLevel,
      energy_level: energyLevel,
      mood,
      symptoms_json: symptoms,
      notes,
      alert_level,
      alert_summary,
    };

    const record = existing ? await existing.update(payload) : await db.PatientCheckin.create(payload);

    return res.status(200).json({
      success: true,
      message:
        alert_level === 'urgent'
          ? 'Check-in registrado. Se notificó una alerta prioritaria a tu equipo médico.'
          : alert_level === 'watch'
            ? 'Check-in registrado. Tu médico podrá ver el seguimiento en su panel.'
            : 'Check-in diario guardado y sincronizado con tus médicos.',
      data: record,
    });
  } catch (err) {
    return next(err);
  }
}

async function getDoctorPatientAlerts(req, res, next) {
  try {
    await ensureCheckinTable();
    const isAdmin = (req.user.roles || []).includes('admin');
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    let patientIds = null;
    if (!isAdmin) {
      const links = await db.DoctorPatient.findAll({
        where: { doctor_id: req.user.id },
        attributes: ['patient_id'],
      });
      patientIds = links.map((l) => l.patient_id);
      if (patientIds.length === 0) {
        return res.status(200).json({ success: true, data: [] });
      }
    }

    const alerts = await db.PatientCheckin.findAll({
      where: {
        checkin_date: { [Op.gte]: cutoffStr },
        ...(patientIds ? { patient_id: { [Op.in]: patientIds } } : {}),
      },
      include: [
        {
          model: db.Patient,
          as: 'patient',
          attributes: ['id', 'medical_record_number', 'clinical_status'],
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name'] }],
        },
      ],
      order: [
        ['checkin_date', 'DESC'],
        ['updated_at', 'DESC'],
      ],
      limit: 20,
    });

    return res.status(200).json({ success: true, data: alerts });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPatientOverview,
  getApprovedReports,
  getMyMedications,
  getMyAppointments,
  requestAppointment,
  getAvailableDoctors,
  updateOwnAppointment,
  getEmergencyCard,
  getPublicEmergencyCard,
  getPatientLegalConsents,
  upsertPatientLegalConsent,
  getMyCheckins,
  upsertTodayCheckin,
  getDoctorPatientAlerts,
};
