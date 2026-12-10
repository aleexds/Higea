'use strict';

const db = require('../models');
const { AppError } = require('../middlewares/error.middleware');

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
        order: [['validated_at', 'DESC']],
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

    const gmPrescriptions = Array.isArray(generalRec?.prescriptions_json) ? generalRec.prescriptions_json : [];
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
              updated_at: generalRec.updated_at || generalRec.updatedAt,
            }
          : null,
        nutrition_summary: nutritionRec
          ? {
              kcal_target: nutritionRec.kcal_target,
              weight_kg: nutritionRec.weight_kg,
              body_fat_pct: nutritionRec.body_fat_pct,
              muscle_mass_pct: nutritionRec.muscle_mass_pct,
              water_ml_target: nutritionRec.water_ml_target,
              primary_goal: nutritionRec.primary_goal,
              dietary_pattern: nutritionRec.dietary_pattern,
              updated_at: nutritionRec.updated_at || nutritionRec.updatedAt,
            }
          : null,
        physio_summary: physioRec
          ? {
              primary_diagnosis: physioRec.primary_diagnosis,
              eva_rest: physioRec.eva_rest,
              eva_load: physioRec.eva_load,
              sessions_completed: physioRec.sessions_completed,
              sessions_planned: physioRec.sessions_planned,
              pain_zones_count: Array.isArray(physioRec.pain_zones_json) ? physioRec.pain_zones_json.length : 0,
              exercise_count: Array.isArray(physioRec.exercise_plan_json) ? physioRec.exercise_plan_json.length : 0,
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
      order: [['validated_at', 'DESC']],
    });
    return res.status(200).json({ success: true, data: reports });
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

async function requestAppointment(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const { doctor_id, scheduled_at, modality, reason } = req.body;

    const appointment = await db.Appointment.create({
      tenant_id: patient.tenant_id,
      patient_id: patient.id,
      doctor_id,
      scheduled_at,
      modality: modality || 'telehealth',
      reason: reason.trim(),
      status: 'scheduled',
    });

    return res.status(201).json({
      success: true,
      message: 'Solicitud de cita registrada correctamente.',
      data: appointment,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAvailableDoctors(req, res, next) {
  try {
    const patient = await findOwnPatient(req.user.id);
    const doctors = await db.User.findAll({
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

module.exports = {
  getPatientOverview,
  getApprovedReports,
  getMyMedications,
  getMyAppointments,
  requestAppointment,
  getAvailableDoctors,
  updateOwnAppointment,
};
