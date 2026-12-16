'use strict';

const { Op } = require('sequelize');
const db = require('../models');
const { AppError } = require('../middlewares/error.middleware');
const { normalizeCedulaCR } = require('../middlewares/validate.middleware');

function isDentalDoctor(user) {
  return Boolean(user && !user.roles?.includes('admin') && /odontolog|ortodon|dent/i.test(user.specialty || ''));
}

function isImagingDoctor(user) {
  return Boolean(
    user &&
      !user.roles?.includes('admin') &&
      /im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(user.specialty || '')
  );
}

function isPhysioDoctor(user) {
  return Boolean(
    user &&
      !user.roles?.includes('admin') &&
      /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol/i.test(user.specialty || '')
  );
}

function isNutritionDoctor(user) {
  return Boolean(
    user &&
      !user.roles?.includes('admin') &&
      /nutrici[oó]n|diet[eé]t|metabolis/i.test(user.specialty || '')
  );
}

function isGeneralMedicineDoctor(user) {
  return Boolean(
    user &&
      !user.roles?.includes('admin') &&
      /medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(user.specialty || '')
  );
}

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

function isImagingStudyRecord(st) {
  if (!st) return false;
  if (['ultrasound', 'ct', 'mri'].includes(st.modality)) return true;
  if (st.metadata?.anatomy_mode || st.metadata?.has_3d_model) return true;
  return isOtherMedicalBranchText(`${st.title || ''} ${st.metadata?.submodality || ''} ${st.metadata?.body_part || ''}`);
}

function isDentalStudyRecord(st) {
  if (!st) return false;
  if (st.metadata?.source === 'dental') return true;
  return isDentalSpecificText(`${st.title || ''} ${st.metadata?.submodality || ''} ${st.metadata?.body_part || ''}`);
}

function isDentalAreaLabel(area) {
  return /ortodon|odont|periodon|endodon|maxilo|dental|rehabilitaci[oó]n oral/i.test(String(area || ''));
}

function isImagingAreaLabel(area) {
  return /im[aá]genes|radiolog|ultrasonid|rayos\s*x|doppler/i.test(String(area || ''));
}

function isPhysioAreaLabel(area) {
  return /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol/i.test(String(area || ''));
}

function isNutritionAreaLabel(area) {
  return /nutrici[oó]n|diet[eé]t|metabolis/i.test(String(area || ''));
}

function buildAppointmentSummary(appointments = []) {
  const list = Array.isArray(appointments) ? appointments : [];
  const inPerson = list.filter((a) => a.modality === 'in_person');
  const telehealth = list.filter((a) => a.modality === 'telehealth');
  const isPresent = (a) => a.attendance_status === 'present' || a.status === 'completed';
  const isAbsent = (a) => a.attendance_status === 'absent' || a.status === 'no_show';

  const presentCount = list.filter(isPresent).length;
  const absentCount = list.filter(isAbsent).length;
  const inPersonPresent = inPerson.filter(isPresent).length;
  const inPersonAbsent = inPerson.filter(isAbsent).length;
  const pendingCount = list.filter((a) => ['scheduled', 'confirmed'].includes(a.status)).length;
  const cancelledCount = list.filter((a) => a.status === 'cancelled').length;
  const concluded = presentCount + absentCount;

  return {
    total: list.length,
    in_person_total: inPerson.length,
    telehealth_total: telehealth.length,
    present_count: presentCount,
    absent_count: absentCount,
    in_person_present: inPersonPresent,
    in_person_absent: inPersonAbsent,
    pending_count: pendingCount,
    cancelled_count: cancelledCount,
    attendance_rate_pct: concluded > 0 ? Math.round((presentCount / concluded) * 100) : null,
  };
}

function belongsToDoctorArea(appt, user) {
  if (!user || user.roles?.includes('admin')) return true;
  if (isDentalDoctor(user)) {
    if (appt.medical_area) {
      return isDentalAreaLabel(appt.medical_area);
    }
    return Number(appt.doctor_id) === Number(user.id) && !isOtherMedicalBranchText(appt.reason || '');
  }
  if (isImagingDoctor(user)) {
    if (appt.medical_area) {
      return isImagingAreaLabel(appt.medical_area);
    }
    return Number(appt.doctor_id) === Number(user.id) && !isDentalSpecificText(appt.reason || '');
  }
  if (isPhysioDoctor(user)) {
    if (appt.medical_area) {
      return isPhysioAreaLabel(appt.medical_area);
    }
    return Number(appt.doctor_id) === Number(user.id);
  }
  if (isNutritionDoctor(user)) {
    if (appt.medical_area) {
      return isNutritionAreaLabel(appt.medical_area);
    }
    return Number(appt.doctor_id) === Number(user.id);
  }
  const docSpec = String(user.specialty || '').trim().toLowerCase();
  if (docSpec && appt.medical_area) {
    const areaLower = String(appt.medical_area).trim().toLowerCase();
    return areaLower.includes(docSpec) || docSpec.includes(areaLower) || Number(appt.doctor_id) === Number(user.id);
  }
  return Number(appt.doctor_id) === Number(user.id);
}

function scopePatientDetailForDoctor(patientModel, user) {
  const json = typeof patientModel.toJSON === 'function' ? patientModel.toJSON() : { ...patientModel };

  if (isDentalDoctor(user)) {
    json.assigned_areas = (json.assigned_areas || []).filter(isDentalAreaLabel);

    const allowedStudies = (json.diagnosticStudies || []).filter(
      (st) => !isImagingStudyRecord(st) && st.modality !== 'lab_panel'
    );
    const allowedStudyIds = new Set(allowedStudies.map((s) => s.id));
    json.diagnosticStudies = allowedStudies.map((st) => ({
      ...st,
      reports: (st.reports || []).filter((r) => !isOtherMedicalBranchText(`${r.findings || ''} ${r.conclusion || ''} ${r.ai_draft || ''}`)),
    }));

    json.diagnosticReports = (json.diagnosticReports || []).filter(
      (r) =>
        (!r.study_id || allowedStudyIds.has(r.study_id)) &&
        !isOtherMedicalBranchText(`${r.findings || ''} ${r.conclusion || ''} ${r.ai_draft || ''}`)
    );

    json.clinicalOrders = (json.clinicalOrders || []).filter(
      (o) => o.order_type !== 'laboratory' && !isOtherMedicalBranchText(`${o.title || ''} ${o.description || ''}`)
    );
  } else if (isImagingDoctor(user)) {
    json.dentalRecord = null;
    json.assigned_areas = (json.assigned_areas || []).filter(isImagingAreaLabel);

    const allowedStudies = (json.diagnosticStudies || []).filter(
      (st) => ['ultrasound', 'xray', 'ct', 'mri'].includes(st.modality) && !isDentalStudyRecord(st)
    );
    const allowedStudyIds = new Set(allowedStudies.map((s) => s.id));
    json.diagnosticStudies = allowedStudies.map((st) => ({
      ...st,
      reports: (st.reports || []).filter(
        (r) => isImagingStudyRecord(st) || !isDentalSpecificText(`${r.findings || ''} ${r.conclusion || ''} ${r.ai_draft || ''}`)
      ),
    }));

    const imagingStudyIds = new Set(allowedStudies.filter(isImagingStudyRecord).map((s) => s.id));
    json.diagnosticReports = (json.diagnosticReports || []).filter(
      (r) =>
        (!r.study_id || allowedStudyIds.has(r.study_id)) &&
        ((r.study_id && imagingStudyIds.has(r.study_id)) ||
          !isDentalSpecificText(`${r.findings || ''} ${r.conclusion || ''} ${r.ai_draft || ''}`))
    );

    json.clinicalOrders = (json.clinicalOrders || []).filter(
      (o) => !isDentalSpecificText(`${o.title || ''} ${o.description || ''}`)
    );
    json.physioRecord = null;
    json.nutritionRecord = null;
  } else if (isPhysioDoctor(user)) {
    json.dentalRecord = null;
    json.nutritionRecord = null;
    json.assigned_areas = (json.assigned_areas || []).filter(isPhysioAreaLabel);
    json.diagnosticStudies = [];
    json.diagnosticReports = [];
    json.clinicalOrders = (json.clinicalOrders || []).filter(
      (o) => !isDentalSpecificText(`${o.title || ''} ${o.description || ''}`)
    );
  } else if (isNutritionDoctor(user)) {
    json.dentalRecord = null;
    json.physioRecord = null;
    json.assigned_areas = (json.assigned_areas || []).filter(isNutritionAreaLabel);
    json.diagnosticStudies = (json.diagnosticStudies || []).filter((st) => st.modality === 'lab_panel');
    json.diagnosticReports = (json.diagnosticReports || []).filter(
      (r) => !isDentalSpecificText(`${r.findings || ''} ${r.conclusion || ''} ${r.ai_draft || ''}`)
    );
    json.clinicalOrders = (json.clinicalOrders || []).filter(
      (o) => o.order_type === 'laboratory' || !isDentalSpecificText(`${o.title || ''} ${o.description || ''}`)
    );
  } else if (isDentalDoctor(user)) {
    json.physioRecord = null;
    json.nutritionRecord = null;
  }

  json.appointments = (json.appointments || []).filter((a) => belongsToDoctorArea(a, user));
  json.appointment_summary = buildAppointmentSummary(json.appointments);

  return json;
}

async function assertDoctorCanAccessPatient(user, patientId) {
  if (user.roles.includes('admin')) return;
  const assignment = await db.DoctorPatient.findOne({
    where: { doctor_id: user.id, patient_id: patientId, status: 'active' },
  });
  if (!assignment) {
    throw new AppError(
      'Acceso denegado: este paciente no pertenece a su cartera asignada.',
      403,
      'PATIENT_NOT_ASSIGNED'
    );
  }
}

async function listClinicDoctors(req, res, next) {
  try {
    const doctors = await db.User.findAll({
      where: { status: 'active' },
      attributes: ['id', 'full_name', 'email', 'specialty', 'phone'],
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

async function getMyPatients(req, res, next) {
  try {
    const isAdmin = req.user.roles.includes('admin');
    const patientWhere = {};
    if (req.query.status) {
      patientWhere.clinical_status = req.query.status;
    }

    const include = [
      { model: db.User, as: 'user', attributes: ['id', 'full_name', 'email', 'cedula', 'phone'] },
      { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      {
        model: db.DiagnosticStudy,
        as: 'diagnosticStudies',
        attributes: ['id', 'patient_id', 'modality', 'title', 'performed_at', 'created_at'],
        required: false,
      },
    ];

    if (!isAdmin) {
      include.push({
        model: db.User,
        as: 'doctors',
        where: { id: req.user.id },
        attributes: [],
        through: { where: { status: 'active' }, attributes: [] },
        required: true,
      });
    }

    const patients = await db.Patient.findAll({
      where: patientWhere,
      include,
      order: [['updated_at', 'DESC']],
    });

    const scoped = patients.map((p) => {
      const json = typeof p.toJSON === 'function' ? p.toJSON() : { ...p };
      if (Array.isArray(json.diagnosticStudies) && json.diagnosticStudies.length > 1) {
        json.diagnosticStudies.sort(
          (a, b) => new Date(b.performed_at || b.created_at || 0).getTime() - new Date(a.performed_at || a.created_at || 0).getTime()
        );
      }
      if (isDentalDoctor(req.user)) {
        json.assigned_areas = (json.assigned_areas || []).filter(isDentalAreaLabel);
        json.diagnosticStudies = (json.diagnosticStudies || []).filter(
          (st) => !isImagingStudyRecord(st) && st.modality !== 'lab_panel'
        );
      } else if (isImagingDoctor(req.user)) {
        json.assigned_areas = (json.assigned_areas || []).filter(isImagingAreaLabel);
        json.diagnosticStudies = (json.diagnosticStudies || []).filter(
          (st) => ['ultrasound', 'xray', 'ct', 'mri'].includes(st.modality) && !isDentalStudyRecord(st)
        );
      } else if (isPhysioDoctor(req.user)) {
        json.assigned_areas = (json.assigned_areas || []).filter(isPhysioAreaLabel);
        json.diagnosticStudies = [];
      } else if (isNutritionDoctor(req.user)) {
        json.assigned_areas = (json.assigned_areas || []).filter(isNutritionAreaLabel);
        json.diagnosticStudies = (json.diagnosticStudies || []).filter((st) => st.modality === 'lab_panel');
      }
      return json;
    });

    return res.status(200).json({ success: true, data: scoped });
  } catch (err) {
    return next(err);
  }
}

/**
 * Busca usuarios con rol 'patient' ya registrados en Higea (por cédula, nombre o correo)
 * para que el médico pueda agregarlos a su cartera y asignarles su área clínica.
 */
async function lookupRegisteredPatients(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    const userWhere = { status: 'active' };

    if (q) {
      const normalized = normalizeCedulaCR(q);
      const compact = q.replace(/-/g, '');
      userWhere[Op.or] = [
        { full_name: { [Op.like]: `%${q}%` } },
        { email: { [Op.like]: `%${q}%` } },
        { cedula: { [Op.like]: `%${q}%` } },
        ...(normalized ? [{ cedula: { [Op.like]: `%${normalized}%` } }] : []),
        ...(compact && compact !== q ? [{ cedula: { [Op.like]: `%${compact}%` } }] : []),
      ];
    }

    const users = await db.User.findAll({
      where: userWhere,
      attributes: ['id', 'full_name', 'email', 'cedula', 'phone', 'created_at'],
      include: [
        {
          model: db.Role,
          as: 'roles',
          where: { name: 'patient' },
          attributes: [],
          through: { attributes: [] },
          required: true,
        },
        {
          model: db.Patient,
          as: 'patientProfile',
          required: false,
        },
      ],
      order: [['created_at', 'DESC']],
      limit: 30,
    });

    const myLinks = await db.DoctorPatient.findAll({
      where: { doctor_id: req.user.id, status: 'active' },
      attributes: ['patient_id'],
    });
    const myPatientIds = new Set(myLinks.map((l) => l.patient_id));

    const results = users.map((u) => {
      const p = u.patientProfile || null;
      const areas = p ? p.assigned_areas || [] : [];
      return {
        user_id: u.id,
        full_name: u.full_name,
        email: u.email,
        cedula: u.cedula,
        phone: u.phone || '',
        patient_id: p?.id || null,
        medical_record_number: p?.medical_record_number || null,
        date_of_birth: p?.date_of_birth || '',
        gender: p?.gender || 'unspecified',
        blood_type: p?.blood_type || '',
        allergies: p?.allergies || '',
        chronic_conditions: p?.chronic_conditions || '',
        clinical_status: p?.clinical_status || 'stable',
        insurance_info: p?.insurance_info || '',
        emergency_contact: p?.emergency_contact || '',
        assigned_areas: areas,
        already_assigned_to_me: p ? myPatientIds.has(p.id) : false,
      };
    });

    // Priorizar pacientes aún no asignados al médico actual para facilitar la búsqueda
    results.sort((a, b) => Number(a.already_assigned_to_me) - Number(b.already_assigned_to_me));

    return res.status(200).json({ success: true, data: results });
  } catch (err) {
    return next(err);
  }
}

/**
 * Añade un paciente ya registrado a la cartera del médico, actualiza TODOS sus datos clínicos
 * y acumula el área clínica en `patients.assigned_areas` (sin borrar áreas previas).
 */
async function assignRegisteredPatient(req, res, next) {
  try {
    const {
      user_id,
      cedula,
      doctor_id,
      area,
      date_of_birth,
      gender,
      blood_type,
      allergies,
      chronic_conditions,
      clinical_status,
      insurance_info,
      emergency_contact,
      phone,
    } = req.body;

    if (!user_id && !cedula) {
      throw new AppError(
        'Debe seleccionar un usuario registrado o ingresar su cédula.',
        400,
        'PATIENT_IDENTIFIER_REQUIRED'
      );
    }

    const userWhere = { status: 'active' };
    if (user_id) {
      userWhere.id = Number(user_id);
    } else {
      const normalized = normalizeCedulaCR(cedula);
      const compact = normalized.replace(/-/g, '');
      userWhere.cedula = { [Op.in]: [...new Set([normalized, compact, String(cedula).trim()].filter(Boolean))] };
    }

    const targetUser = await db.User.findOne({
      where: userWhere,
      include: [
        {
          model: db.Role,
          as: 'roles',
          where: { name: 'patient' },
          attributes: ['id', 'name'],
          through: { attributes: [] },
          required: true,
        },
      ],
    });

    if (!targetUser) {
      throw new AppError(
        'No se encontró un paciente registrado con esa cédula o usuario. El paciente debe registrarse primero.',
        404,
        'REGISTERED_PATIENT_NOT_FOUND'
      );
    }

    const cleanArea = String(area || '').trim();
    if (cleanArea.length < 2) {
      throw new AppError('Debe indicar el área clínica donde se añade el paciente.', 400, 'AREA_REQUIRED');
    }

    const result = await db.sequelize.transaction(async (t) => {
      if (phone !== undefined && String(phone).trim()) {
        await targetUser.update({ phone: String(phone).trim() }, { transaction: t });
      }

      let patient = await db.Patient.findOne({
        where: { user_id: targetUser.id },
        transaction: t,
      });

      const currentAreas = patient ? patient.assigned_areas || [] : [];
      const areaKey = cleanArea
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const alreadyHadArea = currentAreas.some(
        (a) =>
          String(a)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '') === areaKey
      );
      const nextAreas = alreadyHadArea ? currentAreas : [...currentAreas, cleanArea];

      const clinicalFields = {
        assigned_areas: nextAreas,
        ...(date_of_birth !== undefined && date_of_birth !== '' ? { date_of_birth } : {}),
        ...(gender !== undefined && gender !== '' ? { gender } : {}),
        ...(blood_type !== undefined ? { blood_type: String(blood_type).trim() || null } : {}),
        ...(allergies !== undefined ? { allergies: String(allergies).trim() || null } : {}),
        ...(chronic_conditions !== undefined ? { chronic_conditions: String(chronic_conditions).trim() || null } : {}),
        ...(clinical_status !== undefined && clinical_status !== '' ? { clinical_status } : {}),
        ...(insurance_info !== undefined ? { insurance_info: String(insurance_info).trim() || null } : {}),
        ...(emergency_contact !== undefined ? { emergency_contact: String(emergency_contact).trim() || null } : {}),
      };

      if (!patient) {
        const mrn = `EXP-${new Date().getFullYear()}-${String(targetUser.id).padStart(4, '0')}`;
        patient = await db.Patient.create(
          {
            user_id: targetUser.id,
            tenant_id: req.user.tenant_id || targetUser.tenant_id || 1,
            medical_record_number: mrn,
            clinical_status: clinical_status || 'stable',
            ...clinicalFields,
          },
          { transaction: t }
        );
      } else {
        await patient.update(clinicalFields, { transaction: t });
      }

      const isAdminCaller = req.user.roles.includes('admin');
      let targetDoctorIds = [];

      if (doctor_id) {
        targetDoctorIds = [Number(doctor_id)];
      } else if (isAdminCaller) {
        // Recepción / Clínica: vincular automáticamente al/los especialista(s) cuya especialidad coincida con el área asignada
        const activeDoctors = await db.User.findAll({
          where: { status: 'active' },
          attributes: ['id', 'specialty'],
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
          transaction: t,
        });
        const isDentalArea = /ortodon|odont|periodon|endodon|maxilo|dental/i.test(areaKey);
        const isRadioArea = /radiolog|imagen|rx|tac/i.test(areaKey);
        const matched = activeDoctors.filter((doc) => {
          const sp = String(doc.specialty || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          if (isDentalArea && /ortodon|odont|dental|rehabilitacion oral/.test(sp)) return true;
          if (isRadioArea && /radiolog|imagen/.test(sp)) return true;
          return sp && (sp.includes(areaKey) || areaKey.includes(sp));
        });
        targetDoctorIds = (matched.length > 0 ? matched : activeDoctors.slice(0, 1)).map((d) => d.id);
      } else {
        targetDoctorIds = [req.user.id];
      }

      for (const docId of targetDoctorIds) {
        const [link] = await db.DoctorPatient.findOrCreate({
          where: { doctor_id: docId, patient_id: patient.id },
          defaults: {
            doctor_id: docId,
            patient_id: patient.id,
            is_primary: currentAreas.length === 0,
            status: 'active',
            assigned_at: new Date(),
          },
          transaction: t,
        });

        if (link.status !== 'active') {
          await link.update({ status: 'active' }, { transaction: t });
        }
      }

      return { patientId: patient.id, assignedAreas: patient.assigned_areas, alreadyHadArea };
    });

    const fullPatient = await db.Patient.findByPk(result.patientId, {
      include: [
        { model: db.User, as: 'user', attributes: ['id', 'full_name', 'email', 'cedula', 'phone'] },
        { model: db.Medication, as: 'medications', where: { status: 'active' }, required: false },
      ],
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyHadArea
        ? `Datos clínicos actualizados para ${targetUser.full_name} en el área ${cleanArea}.`
        : `${targetUser.full_name} fue agregado correctamente al área ${cleanArea}.`,
      data: {
        patient: fullPatient,
        assigned_areas: fullPatient.assigned_areas || [],
        added_area: cleanArea,
        already_had_area: result.alreadyHadArea,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getPatientDetail(req, res, next) {
  try {
    await assertDoctorCanAccessPatient(req.user, Number(req.params.id));

    const patient = await db.Patient.findByPk(req.params.id, {
      include: [
        { model: db.User, as: 'user', attributes: ['id', 'full_name', 'email', 'cedula', 'phone', 'created_at'] },
        { model: db.ClinicalOrder, as: 'clinicalOrders' },
        {
          model: db.DiagnosticStudy,
          as: 'diagnosticStudies',
          include: [{ model: db.DiagnosticReport, as: 'reports' }],
        },
        {
          model: db.DiagnosticReport,
          as: 'diagnosticReports',
          required: false,
        },
        {
          model: db.Medication,
          as: 'medications',
          include: [{ model: db.MedicationSchedule, as: 'schedules' }],
        },
        {
          model: db.Appointment,
          as: 'appointments',
          include: [{ model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] }],
        },
        { model: db.DentalRecord, as: 'dentalRecord', required: false },
        ...(db.PhysioRecord ? [{ model: db.PhysioRecord, as: 'physioRecord', required: false }] : []),
        ...(db.NutritionRecord ? [{ model: db.NutritionRecord, as: 'nutritionRecord', required: false }] : []),
      ],
    });

    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');
    return res.status(200).json({ success: true, data: scopePatientDetailForDoctor(patient, req.user) });
  } catch (err) {
    return next(err);
  }
}

async function updatePatientClinicalProfile(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const {
      blood_type,
      allergies,
      chronic_conditions,
      clinical_status,
      insurance_info,
      emergency_contact,
      date_of_birth,
      gender,
    } = req.body;

    await patient.update({
      ...(blood_type !== undefined ? { blood_type: String(blood_type).trim() || null } : {}),
      ...(allergies !== undefined ? { allergies: String(allergies).trim() || null } : {}),
      ...(chronic_conditions !== undefined ? { chronic_conditions: String(chronic_conditions).trim() || null } : {}),
      ...(clinical_status !== undefined && clinical_status !== '' ? { clinical_status } : {}),
      ...(insurance_info !== undefined ? { insurance_info: String(insurance_info).trim() || null } : {}),
      ...(emergency_contact !== undefined ? { emergency_contact: String(emergency_contact).trim() || null } : {}),
      ...(date_of_birth !== undefined && date_of_birth !== '' ? { date_of_birth } : {}),
      ...(gender !== undefined && gender !== '' ? { gender } : {}),
    });

    const updated = await db.Patient.findByPk(patientId, {
      include: [
        { model: db.User, as: 'user', attributes: ['id', 'full_name', 'email', 'cedula', 'phone', 'created_at'] },
        { model: db.ClinicalOrder, as: 'clinicalOrders' },
        {
          model: db.DiagnosticStudy,
          as: 'diagnosticStudies',
          include: [{ model: db.DiagnosticReport, as: 'reports' }],
        },
        { model: db.DiagnosticReport, as: 'diagnosticReports', required: false },
        {
          model: db.Medication,
          as: 'medications',
          include: [{ model: db.MedicationSchedule, as: 'schedules' }],
        },
        {
          model: db.Appointment,
          as: 'appointments',
          include: [{ model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] }],
        },
        { model: db.DentalRecord, as: 'dentalRecord', required: false },
        ...(db.PhysioRecord ? [{ model: db.PhysioRecord, as: 'physioRecord', required: false }] : []),
        ...(db.NutritionRecord ? [{ model: db.NutritionRecord, as: 'nutritionRecord', required: false }] : []),
      ],
    });

    return res.status(200).json({
      success: true,
      message: 'Expediente clínico actualizado correctamente.',
      data: scopePatientDetailForDoctor(updated, req.user),
    });
  } catch (err) {
    return next(err);
  }
}

async function listReports(req, res, next) {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (!req.user.roles.includes('admin')) {
      where.doctor_id = req.user.id;
    }

    const reports = await db.DiagnosticReport.findAll({
      where,
      include: [
        { model: db.DiagnosticStudy, as: 'study', attributes: ['id', 'title', 'modality', 'performed_at', 'metadata'] },
        {
          model: db.Patient,
          as: 'patient',
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    const scopedReports = isDentalDoctor(req.user)
      ? reports.filter(
          (r) =>
            !isImagingStudyRecord(r.study) &&
            r.study?.modality !== 'lab_panel' &&
            !isOtherMedicalBranchText(`${r.study?.title || ''} ${r.findings || ''} ${r.conclusion || ''}`)
        )
      : isImagingDoctor(req.user)
        ? reports.filter(
            (r) =>
              !isDentalStudyRecord(r.study) &&
              r.study?.modality !== 'lab_panel' &&
              (isImagingStudyRecord(r.study) ||
                !isDentalSpecificText(`${r.study?.title || ''} ${r.findings || ''} ${r.conclusion || ''}`))
          )
        : reports;

    return res.status(200).json({ success: true, data: scopedReports });
  } catch (err) {
    return next(err);
  }
}

async function createClinicalOrder(req, res, next) {
  try {
    const { patient_id, order_type, title, description, priority } = req.body;
    await assertDoctorCanAccessPatient(req.user, patient_id);
    const patient = await db.Patient.findByPk(patient_id);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const order = await db.ClinicalOrder.create({
      tenant_id: req.user.tenant_id || patient.tenant_id,
      patient_id: patient.id,
      doctor_id: req.user.id,
      order_type,
      title: title.trim(),
      description: description || null,
      priority: priority || 'normal',
      status: 'pending',
    });

    return res.status(201).json({ success: true, data: order });
  } catch (err) {
    return next(err);
  }
}

async function listDiagnosticStudies(req, res, next) {
  try {
    const isAdmin = req.user.roles.includes('admin');
    const where = {};
    if (req.query.modality) {
      where.modality = req.query.modality;
    } else if (isImagingDoctor(req.user)) {
      where.modality = { [Op.in]: ['ultrasound', 'xray', 'ct', 'mri'] };
    }

    if (!isAdmin) {
      const links = await db.DoctorPatient.findAll({
        where: { doctor_id: req.user.id, status: 'active' },
        attributes: ['patient_id'],
      });
      const patientIds = links.map((l) => l.patient_id);
      if (patientIds.length === 0) {
        return res.status(200).json({ success: true, data: [] });
      }
      where.patient_id = { [Op.in]: patientIds };
    }

    const studies = await db.DiagnosticStudy.findAll({
      where,
      include: [
        {
          model: db.Patient,
          as: 'patient',
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula', 'email'] }],
        },
        { model: db.DiagnosticReport, as: 'reports' },
      ],
    });

    const sortedStudies = [...studies].sort(
      (a, b) => new Date(b.performed_at || b.created_at || 0).getTime() - new Date(a.performed_at || a.created_at || 0).getTime()
    );

    const filtered = isImagingDoctor(req.user)
      ? sortedStudies.filter((s) => !isDentalStudyRecord(s))
      : isDentalDoctor(req.user)
        ? sortedStudies.filter((s) => !isImagingStudyRecord(s) && s.modality !== 'lab_panel')
        : sortedStudies;

    return res.status(200).json({ success: true, data: filtered });
  } catch (err) {
    return next(err);
  }
}

async function createDiagnosticStudy(req, res, next) {
  try {
    const { order_id, patient_id, modality, title, file_url, metadata } = req.body;
    await assertDoctorCanAccessPatient(req.user, patient_id);
    const patient = await db.Patient.findByPk(patient_id);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const study = await db.DiagnosticStudy.create({
      order_id: order_id || null,
      patient_id: patient.id,
      tenant_id: req.user.tenant_id || patient.tenant_id,
      modality,
      title: title.trim(),
      file_url: file_url || null,
      metadata: metadata || null,
      performed_at: new Date(),
      status: 'uploaded',
    });

    return res.status(201).json({ success: true, data: study });
  } catch (err) {
    return next(err);
  }
}

async function validateReport(req, res, next) {
  try {
    const report = await db.DiagnosticReport.findByPk(req.params.id);
    if (!report) throw new AppError('Reporte diagnóstico no encontrado.', 404, 'REPORT_NOT_FOUND');
    await assertDoctorCanAccessPatient(req.user, report.patient_id);

    const { status, findings, conclusion, priority } = req.body;
    await report.update({
      status,
      findings: findings !== undefined ? findings : report.findings,
      conclusion: conclusion !== undefined ? conclusion : report.conclusion,
      priority: priority || report.priority,
      validated_by: req.user.id,
      validated_at: new Date(),
    });

    if (status === 'approved') {
      await db.DiagnosticStudy.update({ status: 'reported' }, { where: { id: report.study_id } });
    }

    return res.status(200).json({
      success: true,
      message:
        status === 'approved'
          ? 'Reporte validado y aprobado por el médico. Ahora es visible en el Portal del Paciente.'
          : 'Estado del reporte actualizado.',
      data: report,
    });
  } catch (err) {
    return next(err);
  }
}

async function prescribeMedication(req, res, next) {
  try {
    const { patient_id, name, dosage, route, instructions, food_warnings, start_date, end_date, schedules } = req.body;
    await assertDoctorCanAccessPatient(req.user, patient_id);
    const patient = await db.Patient.findByPk(patient_id);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const medication = await db.sequelize.transaction(async (t) => {
      const med = await db.Medication.create(
        {
          patient_id: patient.id,
          doctor_id: req.user.id,
          tenant_id: req.user.tenant_id || patient.tenant_id,
          name: name.trim(),
          dosage: dosage.trim(),
          route: route || 'oral',
          instructions: instructions || null,
          food_warnings: food_warnings || null,
          start_date,
          end_date: end_date || null,
          status: 'active',
        },
        { transaction: t }
      );

      if (Array.isArray(schedules) && schedules.length > 0) {
        await db.MedicationSchedule.bulkCreate(
          schedules.map((s) => ({
            medication_id: med.id,
            time_of_day: s.time_of_day,
            scheduled_time: s.scheduled_time || null,
            dose_amount: s.dose_amount || '1 tableta',
            notes: s.notes || null,
            is_active: true,
          })),
          { transaction: t }
        );
      }

      return med;
    });

    const fullMed = await db.Medication.findByPk(medication.id, {
      include: [{ model: db.MedicationSchedule, as: 'schedules' }],
    });

    return res.status(201).json({ success: true, data: fullMed });
  } catch (err) {
    return next(err);
  }
}

async function getDoctorAppointments(req, res, next) {
  try {
    const where = req.user.roles.includes('admin') ? {} : { doctor_id: req.user.id };
    if (req.query.status) where.status = req.query.status;

    const appointments = await db.Appointment.findAll({
      where,
      include: [
        {
          model: db.Patient,
          as: 'patient',
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'email'] }],
        },
        {
          model: db.User,
          as: 'doctor',
          attributes: ['id', 'full_name', 'specialty'],
        },
      ],
      order: [['scheduled_at', 'ASC']],
    });

    const scopedAppointments = appointments.filter((a) => belongsToDoctorArea(a, req.user));

    return res.status(200).json({ success: true, data: scopedAppointments });
  } catch (err) {
    return next(err);
  }
}

async function createAppointment(req, res, next) {
  try {
    const {
      patient_id,
      doctor_id,
      scheduled_at,
      duration_minutes,
      modality,
      medical_area,
      location_or_link,
      reason,
      preparation_notes,
    } = req.body;
    const patient = await db.Patient.findByPk(patient_id);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    let targetDoctorId = req.user.id;
    let resolvedArea = String(medical_area || '').trim();
    let finalReason = String(reason || '').trim();

    // Si Medicina General (o Admin) redirige/refiere el paciente a otro especialista
    const requestedDoctorId = doctor_id ? Number(doctor_id) : null;
    if (requestedDoctorId && requestedDoctorId !== req.user.id) {
      const targetDoc = await db.User.findByPk(requestedDoctorId, {
        attributes: ['id', 'full_name', 'specialty', 'status'],
      });
      if (!targetDoc) throw new AppError('Especialista destino no encontrado.', 404, 'DOCTOR_NOT_FOUND');
      targetDoctorId = targetDoc.id;
      if (!resolvedArea) resolvedArea = String(targetDoc.specialty || '').trim() || 'Consulta Especializada';

      // Asegurar vínculo paciente-especialista en doctor_patients
      const existingLink = await db.DoctorPatient.findOne({
        where: { doctor_id: targetDoctorId, patient_id: patient.id },
      });
      if (!existingLink) {
        await db.DoctorPatient.create({
          doctor_id: targetDoctorId,
          patient_id: patient.id,
          is_primary: false,
          status: 'active',
          assigned_at: new Date(),
        });
      } else if (existingLink.status !== 'active') {
        await existingLink.update({ status: 'active' });
      }

      // Agregar el área destino a assigned_areas del paciente
      const currentAreas = Array.isArray(patient.assigned_areas) ? [...patient.assigned_areas] : [];
      if (resolvedArea && !currentAreas.some((a) => String(a).toLowerCase() === resolvedArea.toLowerCase())) {
        currentAreas.push(resolvedArea);
        await patient.update({ assigned_areas: currentAreas });
      }

      // Garantizar especificación obligatoria "Primer control medicina general" en referencias de Medicina General
      if (isGeneralMedicineDoctor(req.user) && !/primer\s+control\s+medicina\s+general/i.test(finalReason)) {
        finalReason = `Primer control medicina general — ${finalReason}`;
      }
    }

    const defaultArea = isDentalDoctor(req.user)
      ? 'Ortodoncia'
      : isImagingDoctor(req.user)
        ? 'Imágenes Médicas'
        : isPhysioDoctor(req.user)
          ? 'Fisioterapia y Rehabilitación Funcional'
          : isNutritionDoctor(req.user)
            ? 'Nutrición Clínica y Metabolismo'
            : String(req.user.specialty || '').trim() || 'Medicina General';

    const appointment = await db.Appointment.create({
      tenant_id: req.user.tenant_id || patient.tenant_id,
      patient_id: patient.id,
      doctor_id: targetDoctorId,
      medical_area: resolvedArea || defaultArea,
      scheduled_at,
      duration_minutes: duration_minutes || 30,
      modality: modality || 'in_person',
      location_or_link: location_or_link || null,
      reason: finalReason,
      preparation_notes: preparation_notes || null,
      status: 'scheduled',
      attendance_status: 'pending',
    });

    return res.status(201).json({ success: true, data: appointment });
  } catch (err) {
    return next(err);
  }
}

async function updateAppointmentStatus(req, res, next) {
  try {
    const appointment = await db.Appointment.findByPk(req.params.id);
    if (!appointment) throw new AppError('Cita médica no encontrada.', 404, 'APPOINTMENT_NOT_FOUND');

    let nextStatus = req.body.status || appointment.status;
    let nextAttendance = req.body.attendance_status || appointment.attendance_status || 'pending';

    if (req.body.attendance_status === 'present' && !req.body.status) {
      nextStatus = 'completed';
    } else if (req.body.attendance_status === 'absent' && !req.body.status) {
      nextStatus = 'no_show';
    } else if (req.body.attendance_status === 'pending' && !req.body.status && ['completed', 'no_show'].includes(appointment.status)) {
      nextStatus = 'scheduled';
    }

    if (req.body.status === 'completed' && !req.body.attendance_status) {
      nextAttendance = 'present';
    } else if (req.body.status === 'no_show' && !req.body.attendance_status) {
      nextAttendance = 'absent';
    } else if (['scheduled', 'confirmed', 'cancelled'].includes(req.body.status) && !req.body.attendance_status) {
      nextAttendance = 'pending';
    }

    await appointment.update({
      status: nextStatus,
      attendance_status: nextAttendance,
      ...(req.body.reminder_sent !== undefined ? { reminder_sent: Boolean(req.body.reminder_sent) } : {}),
    });

    return res.status(200).json({ success: true, data: appointment });
  } catch (err) {
    return next(err);
  }
}

async function deleteAppointment(req, res, next) {
  try {
    const appointment = await db.Appointment.findByPk(req.params.id);
    if (!appointment) throw new AppError('Cita médica no encontrada.', 404, 'APPOINTMENT_NOT_FOUND');

    const isAdmin = req.user.roles.includes('admin');
    if (!isAdmin && Number(appointment.doctor_id) !== Number(req.user.id)) {
      throw new AppError('No tiene permiso para eliminar esta cita.', 403, 'APPOINTMENT_FORBIDDEN');
    }

    await appointment.destroy();
    return res.status(200).json({
      success: true,
      message: 'Cita eliminada del registro correctamente.',
      data: { id: Number(req.params.id) },
    });
  } catch (err) {
    return next(err);
  }
}

async function listClinicalDocuments(req, res, next) {
  try {
    const where = req.query.category ? { category: req.query.category } : {};
    const docs = await db.ClinicalDocument.findAll({ where, order: [['created_at', 'DESC']] });
    return res.status(200).json({ success: true, data: docs });
  } catch (err) {
    return next(err);
  }
}

async function createClinicalDocument(req, res, next) {
  try {
    const { title, category, source, content, tags } = req.body;
    const doc = await db.ClinicalDocument.create({
      tenant_id: req.user.tenant_id || null,
      title: title.trim(),
      category: category || 'general',
      source: source || null,
      content,
      tags: tags || [],
      created_by: req.user.id,
    });
    return res.status(201).json({ success: true, data: doc });
  } catch (err) {
    return next(err);
  }
}

/**
 * Calcula métricas agregadas a partir de un arreglo de 32 piezas FDI.
 */
function summarizeTeethMetrics(teeth = []) {
  const list = Array.isArray(teeth) ? teeth : [];
  const isWisdom = (fdi) => [18, 28, 38, 48].includes(Number(fdi));
  const presentCount = list.filter((t) => t.present !== false && t.status !== 'missing').length;
  const missingCount = list.filter((t) => (t.present === false || t.status === 'missing') && !isWisdom(t.fdi)).length;
  const cariesDeepCount = list.filter((t) => t.present !== false && (t.status === 'caries_deep' || t.status === 'endodontics')).length;
  const cariesIncipCount = list.filter((t) => t.present !== false && t.status === 'caries_incipient').length;
  const cariesCount = cariesDeepCount + cariesIncipCount;
  const crookedCount = list.filter(
    (t) =>
      t.present !== false &&
      (t.status === 'malocclusion' ||
        Math.abs(t.alignment?.rotY || 0) > 0.12 ||
        Math.abs(t.alignment?.tiltZ || 0) > 0.1 ||
        Math.abs(t.alignment?.offsetZ || 0) > 0.028)
  ).length;
  const oralHealthScore = Math.max(
    42,
    Math.min(100, 100 - missingCount * 6 - cariesDeepCount * 9 - cariesIncipCount * 4 - Math.round(crookedCount * 2))
  );
  return { presentCount, missingCount, cariesCount, crookedCount, oralHealthScore };
}

function formatDentalRecord(rec) {
  if (!rec) return null;
  return {
    id: rec.id,
    patient_id: rec.patient_id,
    study_id: rec.last_study_id,
    report_id: rec.last_report_id,
    oral_health_score: rec.oral_health_score,
    present_count: rec.present_count,
    missing_count: rec.missing_count,
    crooked_count: rec.crooked_count,
    caries_count: rec.caries_count,
    occlusion_class: rec.occlusion_class,
    ai_summary: rec.ai_summary,
    clinical_notes: rec.clinical_notes || '',
    teeth: Array.isArray(rec.teeth_json) ? rec.teeth_json : [],
    reference_photos: rec.reference_photos_json || [],
    treatment_plan: rec.treatment_plan_json || null,
    updated_at: rec.updated_at,
  };
}

/**
 * Obtiene el expediente dental 3D guardado (modelo 32 piezas + odontograma + fotos + plan) de un paciente.
 */
async function getPatientDentalRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId, {
      include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
    });
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const record = await db.DentalRecord.findOne({ where: { patient_id: patientId } });
    return res.status(200).json({
      success: true,
      data: {
        has_record: Boolean(record),
        patient_id: patientId,
        patient_name: patient.user?.full_name || null,
        record: formatDentalRecord(record),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Guarda o actualiza en MySQL el modelo 3D, odontograma, fotografías y plan de costos del paciente.
 */
async function upsertPatientDentalRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const existing = await db.DentalRecord.findOne({ where: { patient_id: patientId } });
    const incomingTeeth = Array.isArray(req.body.teeth) ? req.body.teeth : existing?.teeth_json || [];
    const metrics = summarizeTeethMetrics(incomingTeeth);

    const payload = {
      patient_id: patientId,
      tenant_id: req.user.tenant_id || patient.tenant_id || null,
      doctor_id: req.user.id,
      last_study_id: req.body.study_id !== undefined ? req.body.study_id : existing?.last_study_id || null,
      last_report_id: req.body.report_id !== undefined ? req.body.report_id : existing?.last_report_id || null,
      oral_health_score: req.body.oral_health_score !== undefined ? Number(req.body.oral_health_score) : metrics.oralHealthScore,
      present_count: metrics.presentCount,
      missing_count: metrics.missingCount,
      crooked_count: metrics.crookedCount,
      caries_count: metrics.cariesCount,
      occlusion_class: req.body.occlusion_class !== undefined ? req.body.occlusion_class : existing?.occlusion_class || null,
      ai_summary: req.body.ai_summary !== undefined ? req.body.ai_summary : existing?.ai_summary || null,
      clinical_notes: req.body.clinical_notes !== undefined ? req.body.clinical_notes : existing?.clinical_notes || null,
      teeth_json: incomingTeeth,
    };

    if (req.body.reference_photos !== undefined) {
      payload.reference_photos_json = Array.isArray(req.body.reference_photos) ? req.body.reference_photos : [];
    }
    if (req.body.treatment_plan !== undefined) {
      payload.treatment_plan_json = req.body.treatment_plan;
    }

    let saved;
    if (existing) {
      await existing.update(payload);
      saved = existing;
    } else {
      saved = await db.DentalRecord.create(payload);
    }

    return res.status(200).json({
      success: true,
      data: {
        has_record: true,
        patient_id: patientId,
        record: formatDentalRecord(saved),
      },
    });
  } catch (err) {
    return next(err);
  }
}

function formatPhysioRecord(rec) {
  if (!rec) return null;
  return {
    id: rec.id,
    patient_id: rec.patient_id,
    primary_diagnosis: rec.primary_diagnosis || '',
    affected_side: rec.affected_side || 'Derecho',
    sessions_completed: Number(rec.sessions_completed) || 0,
    sessions_planned: Number(rec.sessions_planned) || 12,
    eva_rest: Number(rec.eva_rest) || 0,
    eva_load: Number(rec.eva_load) || 0,
    functional_scale_name: rec.functional_scale_name || 'WOMAC',
    functional_score: Number(rec.functional_score) || 0,
    precautions: rec.precautions || '',
    ai_rehab_summary: rec.ai_rehab_summary || '',
    pain_zones: Array.isArray(rec.pain_zones_json) ? rec.pain_zones_json : [],
    rom_records: Array.isArray(rec.rom_records_json) ? rec.rom_records_json : [],
    exercise_plan: Array.isArray(rec.exercise_plan_json) ? rec.exercise_plan_json : [],
    soap_notes: Array.isArray(rec.soap_notes_json) ? rec.soap_notes_json : [],
    updated_at: rec.updated_at,
  };
}

async function getPatientPhysioRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId, {
      include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
    });
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const record = await db.PhysioRecord.findOne({ where: { patient_id: patientId } });
    return res.status(200).json({
      success: true,
      data: {
        has_record: Boolean(record),
        patient_id: patientId,
        patient_name: patient.user?.full_name || null,
        record: formatPhysioRecord(record),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function upsertPatientPhysioRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const existing = await db.PhysioRecord.findOne({ where: { patient_id: patientId } });
    const payload = {
      patient_id: patientId,
      tenant_id: req.user.tenant_id || patient.tenant_id || 1,
      doctor_id: req.user.id,
      primary_diagnosis: req.body.primary_diagnosis !== undefined ? req.body.primary_diagnosis : existing?.primary_diagnosis || '',
      affected_side: req.body.affected_side !== undefined ? req.body.affected_side : existing?.affected_side || 'Derecho',
      sessions_completed: req.body.sessions_completed !== undefined ? Number(req.body.sessions_completed) : existing?.sessions_completed ?? 0,
      sessions_planned: req.body.sessions_planned !== undefined ? Number(req.body.sessions_planned) : existing?.sessions_planned ?? 12,
      eva_rest: req.body.eva_rest !== undefined ? Number(req.body.eva_rest) : existing?.eva_rest ?? 0,
      eva_load: req.body.eva_load !== undefined ? Number(req.body.eva_load) : existing?.eva_load ?? 0,
      functional_scale_name: req.body.functional_scale_name !== undefined ? req.body.functional_scale_name : existing?.functional_scale_name || 'WOMAC',
      functional_score: req.body.functional_score !== undefined ? Number(req.body.functional_score) : existing?.functional_score ?? 0,
      precautions: req.body.precautions !== undefined ? req.body.precautions : existing?.precautions || '',
      ai_rehab_summary: req.body.ai_rehab_summary !== undefined ? req.body.ai_rehab_summary : existing?.ai_rehab_summary || '',
      pain_zones_json: Array.isArray(req.body.pain_zones) ? req.body.pain_zones : existing?.pain_zones_json || [],
      rom_records_json: Array.isArray(req.body.rom_records) ? req.body.rom_records : existing?.rom_records_json || [],
      exercise_plan_json: Array.isArray(req.body.exercise_plan) ? req.body.exercise_plan : existing?.exercise_plan_json || [],
      soap_notes_json: Array.isArray(req.body.soap_notes) ? req.body.soap_notes : existing?.soap_notes_json || [],
    };

    let saved;
    if (existing) {
      await existing.update(payload);
      saved = existing;
    } else {
      saved = await db.PhysioRecord.create(payload);
    }

    return res.status(200).json({
      success: true,
      data: {
        has_record: true,
        patient_id: patientId,
        record: formatPhysioRecord(saved),
      },
    });
  } catch (err) {
    return next(err);
  }
}

function formatNutritionRecord(rec) {
  if (!rec) return null;
  return {
    id: rec.id,
    patient_id: rec.patient_id,
    doctor_id: rec.doctor_id,
    primary_goal: rec.primary_goal || '',
    dietary_pattern: rec.dietary_pattern || 'Mediterránea balanceada',
    activity_level: rec.activity_level || 'moderate',
    weight_kg: Number(rec.weight_kg) || 70,
    height_cm: Number(rec.height_cm) || 170,
    waist_cm: Number(rec.waist_cm) || 84,
    hip_cm: Number(rec.hip_cm) || 96,
    body_fat_pct: Number(rec.body_fat_pct) || 24,
    muscle_mass_pct: Number(rec.muscle_mass_pct) || 38,
    visceral_fat_level: Number(rec.visceral_fat_level) || 7,
    water_pct: Number(rec.water_pct) || 55,
    kcal_target: Number(rec.kcal_target) || 1950,
    protein_g: Number(rec.protein_g) || 120,
    carbs_g: Number(rec.carbs_g) || 200,
    fat_g: Number(rec.fat_g) || 65,
    fiber_g: Number(rec.fiber_g) || 30,
    water_ml_target: Number(rec.water_ml_target) || 2400,
    allergies_intolerances: rec.allergies_intolerances || '',
    clinical_precautions: rec.clinical_precautions || '',
    ai_nutrition_summary: rec.ai_nutrition_summary || '',
    anthropometry_history: Array.isArray(rec.anthropometry_history_json) ? rec.anthropometry_history_json : [],
    biochemical_markers: rec.biochemical_markers_json && typeof rec.biochemical_markers_json === 'object' ? rec.biochemical_markers_json : {},
    meal_plan: Array.isArray(rec.meal_plan_json) ? rec.meal_plan_json : [],
    food_diary_notes: Array.isArray(rec.food_diary_notes_json) ? rec.food_diary_notes_json : [],
    updated_at: rec.updated_at,
  };
}

async function getPatientNutritionRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId, {
      include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
    });
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const record = await db.NutritionRecord.findOne({ where: { patient_id: patientId } });
    return res.status(200).json({
      success: true,
      data: {
        has_record: Boolean(record),
        patient_id: patientId,
        patient_name: patient.user?.full_name || null,
        record: formatNutritionRecord(record),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function upsertPatientNutritionRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const existing = await db.NutritionRecord.findOne({ where: { patient_id: patientId } });
    const payload = {
      patient_id: patientId,
      tenant_id: req.user.tenant_id || patient.tenant_id || 1,
      doctor_id: req.user.id,
      primary_goal: req.body.primary_goal !== undefined ? req.body.primary_goal : existing?.primary_goal || '',
      dietary_pattern: req.body.dietary_pattern !== undefined ? req.body.dietary_pattern : existing?.dietary_pattern || 'Mediterránea balanceada',
      activity_level: req.body.activity_level !== undefined ? req.body.activity_level : existing?.activity_level || 'moderate',
      weight_kg: req.body.weight_kg !== undefined ? Number(req.body.weight_kg) : Number(existing?.weight_kg) || 70,
      height_cm: req.body.height_cm !== undefined ? Number(req.body.height_cm) : Number(existing?.height_cm) || 170,
      waist_cm: req.body.waist_cm !== undefined ? Number(req.body.waist_cm) : Number(existing?.waist_cm) || 84,
      hip_cm: req.body.hip_cm !== undefined ? Number(req.body.hip_cm) : Number(existing?.hip_cm) || 96,
      body_fat_pct: req.body.body_fat_pct !== undefined ? Number(req.body.body_fat_pct) : Number(existing?.body_fat_pct) || 24,
      muscle_mass_pct: req.body.muscle_mass_pct !== undefined ? Number(req.body.muscle_mass_pct) : Number(existing?.muscle_mass_pct) || 38,
      visceral_fat_level: req.body.visceral_fat_level !== undefined ? Number(req.body.visceral_fat_level) : Number(existing?.visceral_fat_level) || 7,
      water_pct: req.body.water_pct !== undefined ? Number(req.body.water_pct) : Number(existing?.water_pct) || 55,
      kcal_target: req.body.kcal_target !== undefined ? Number(req.body.kcal_target) : Number(existing?.kcal_target) || 1950,
      protein_g: req.body.protein_g !== undefined ? Number(req.body.protein_g) : Number(existing?.protein_g) || 120,
      carbs_g: req.body.carbs_g !== undefined ? Number(req.body.carbs_g) : Number(existing?.carbs_g) || 200,
      fat_g: req.body.fat_g !== undefined ? Number(req.body.fat_g) : Number(existing?.fat_g) || 65,
      fiber_g: req.body.fiber_g !== undefined ? Number(req.body.fiber_g) : Number(existing?.fiber_g) || 30,
      water_ml_target: req.body.water_ml_target !== undefined ? Number(req.body.water_ml_target) : Number(existing?.water_ml_target) || 2400,
      allergies_intolerances: req.body.allergies_intolerances !== undefined ? req.body.allergies_intolerances : existing?.allergies_intolerances || '',
      clinical_precautions: req.body.clinical_precautions !== undefined ? req.body.clinical_precautions : existing?.clinical_precautions || '',
      ai_nutrition_summary: req.body.ai_nutrition_summary !== undefined ? req.body.ai_nutrition_summary : existing?.ai_nutrition_summary || '',
      anthropometry_history_json: Array.isArray(req.body.anthropometry_history)
        ? req.body.anthropometry_history
        : existing?.anthropometry_history_json || [],
      biochemical_markers_json:
        req.body.biochemical_markers && typeof req.body.biochemical_markers === 'object'
          ? req.body.biochemical_markers
          : existing?.biochemical_markers_json || {},
      meal_plan_json: Array.isArray(req.body.meal_plan) ? req.body.meal_plan : existing?.meal_plan_json || [],
      food_diary_notes_json: Array.isArray(req.body.food_diary_notes)
        ? req.body.food_diary_notes
        : existing?.food_diary_notes_json || [],
    };

    let saved;
    if (existing) {
      await existing.update(payload);
      saved = existing;
    } else {
      saved = await db.NutritionRecord.create(payload);
    }

    return res.status(200).json({
      success: true,
      data: {
        has_record: true,
        patient_id: patientId,
        record: formatNutritionRecord(saved),
      },
    });
  } catch (err) {
    return next(err);
  }
}

function formatGeneralMedicineRecord(rec) {
  if (!rec) {
    return {
      systolic_bp: 120,
      diastolic_bp: 78,
      heart_rate_bpm: 72,
      respiratory_rate: 16,
      temperature_c: 36.6,
      spo2_pct: 98,
      blood_glucose_mg_dl: 96,
      weight_kg: 72.0,
      height_cm: 170.0,
      chief_complaint: '',
      primary_diagnosis: '',
      cie10_code: '',
      cardiovascular_risk_pct: 4.5,
      clinical_alerts: '',
      ai_clinical_summary: '',
      system_findings: {},
      prescriptions: [],
      lab_orders: [],
      vitals_history: [],
      soap_consultations: [],
    };
  }
  return {
    id: rec.id,
    patient_id: rec.patient_id,
    doctor_id: rec.doctor_id,
    systolic_bp: Number(rec.systolic_bp) || 120,
    diastolic_bp: Number(rec.diastolic_bp) || 78,
    heart_rate_bpm: Number(rec.heart_rate_bpm) || 72,
    respiratory_rate: Number(rec.respiratory_rate) || 16,
    temperature_c: Number(rec.temperature_c) || 36.6,
    spo2_pct: Number(rec.spo2_pct) || 98,
    blood_glucose_mg_dl: Number(rec.blood_glucose_mg_dl) || 96,
    weight_kg: Number(rec.weight_kg) || 72.0,
    height_cm: Number(rec.height_cm) || 170.0,
    chief_complaint: rec.chief_complaint || '',
    primary_diagnosis: rec.primary_diagnosis || '',
    cie10_code: rec.cie10_code || '',
    cardiovascular_risk_pct: Number(rec.cardiovascular_risk_pct) || 4.5,
    clinical_alerts: rec.clinical_alerts || '',
    ai_clinical_summary: rec.ai_clinical_summary || '',
    system_findings: rec.system_findings_json || {},
    prescriptions: rec.prescriptions_json || [],
    lab_orders: rec.lab_orders_json || [],
    vitals_history: rec.vitals_history_json || [],
    soap_consultations: rec.soap_consultations_json || [],
    updated_at: rec.updated_at || null,
  };
}

async function getPatientGeneralMedicineRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId, {
      include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
    });
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const record = await db.GeneralMedicineRecord.findOne({ where: { patient_id: patientId } });
    return res.status(200).json({
      success: true,
      data: {
        has_record: Boolean(record),
        patient_id: patientId,
        patient_name: patient.user?.full_name || null,
        record: formatGeneralMedicineRecord(record),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function upsertPatientGeneralMedicineRecord(req, res, next) {
  try {
    const patientId = Number(req.params.id);
    await assertDoctorCanAccessPatient(req.user, patientId);

    const patient = await db.Patient.findByPk(patientId);
    if (!patient) throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');

    const existing = await db.GeneralMedicineRecord.findOne({ where: { patient_id: patientId } });
    const payload = {
      patient_id: patientId,
      tenant_id: req.user.tenant_id || patient.tenant_id || 1,
      doctor_id: req.user.id,
      systolic_bp: req.body.systolic_bp !== undefined ? Number(req.body.systolic_bp) : Number(existing?.systolic_bp) || 120,
      diastolic_bp: req.body.diastolic_bp !== undefined ? Number(req.body.diastolic_bp) : Number(existing?.diastolic_bp) || 78,
      heart_rate_bpm: req.body.heart_rate_bpm !== undefined ? Number(req.body.heart_rate_bpm) : Number(existing?.heart_rate_bpm) || 72,
      respiratory_rate: req.body.respiratory_rate !== undefined ? Number(req.body.respiratory_rate) : Number(existing?.respiratory_rate) || 16,
      temperature_c: req.body.temperature_c !== undefined ? Number(req.body.temperature_c) : Number(existing?.temperature_c) || 36.6,
      spo2_pct: req.body.spo2_pct !== undefined ? Number(req.body.spo2_pct) : Number(existing?.spo2_pct) || 98,
      blood_glucose_mg_dl: req.body.blood_glucose_mg_dl !== undefined ? Number(req.body.blood_glucose_mg_dl) : Number(existing?.blood_glucose_mg_dl) || 96,
      weight_kg: req.body.weight_kg !== undefined ? Number(req.body.weight_kg) : Number(existing?.weight_kg) || 72.0,
      height_cm: req.body.height_cm !== undefined ? Number(req.body.height_cm) : Number(existing?.height_cm) || 170.0,
      chief_complaint: req.body.chief_complaint !== undefined ? req.body.chief_complaint : existing?.chief_complaint || '',
      primary_diagnosis: req.body.primary_diagnosis !== undefined ? req.body.primary_diagnosis : existing?.primary_diagnosis || '',
      cie10_code: req.body.cie10_code !== undefined ? req.body.cie10_code : existing?.cie10_code || '',
      cardiovascular_risk_pct: req.body.cardiovascular_risk_pct !== undefined ? Number(req.body.cardiovascular_risk_pct) : Number(existing?.cardiovascular_risk_pct) || 4.5,
      clinical_alerts: req.body.clinical_alerts !== undefined ? req.body.clinical_alerts : existing?.clinical_alerts || '',
      ai_clinical_summary: req.body.ai_clinical_summary !== undefined ? req.body.ai_clinical_summary : existing?.ai_clinical_summary || '',
      system_findings_json: req.body.system_findings && typeof req.body.system_findings === 'object' ? req.body.system_findings : existing?.system_findings_json || {},
      prescriptions_json: Array.isArray(req.body.prescriptions) ? req.body.prescriptions : existing?.prescriptions_json || [],
      lab_orders_json: Array.isArray(req.body.lab_orders) ? req.body.lab_orders : existing?.lab_orders_json || [],
      vitals_history_json: Array.isArray(req.body.vitals_history) ? req.body.vitals_history : existing?.vitals_history_json || [],
      soap_consultations_json: Array.isArray(req.body.soap_consultations) ? req.body.soap_consultations : existing?.soap_consultations_json || [],
    };

    let saved;
    if (existing) {
      await existing.update(payload);
      saved = existing;
    } else {
      saved = await db.GeneralMedicineRecord.create(payload);
    }

    return res.status(200).json({
      success: true,
      data: {
        has_record: true,
        patient_id: patientId,
        record: formatGeneralMedicineRecord(saved),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listClinicDoctors,
  getMyPatients,
  lookupRegisteredPatients,
  assignRegisteredPatient,
  getPatientDetail,
  updatePatientClinicalProfile,
  getPatientDentalRecord,
  upsertPatientDentalRecord,
  getPatientPhysioRecord,
  upsertPatientPhysioRecord,
  getPatientNutritionRecord,
  upsertPatientNutritionRecord,
  getPatientGeneralMedicineRecord,
  upsertPatientGeneralMedicineRecord,
  listReports,
  createClinicalOrder,
  listDiagnosticStudies,
  createDiagnosticStudy,
  validateReport,
  prescribeMedication,
  getDoctorAppointments,
  createAppointment,
  updateAppointmentStatus,
  deleteAppointment,
  listClinicalDocuments,
  createClinicalDocument,
  assertDoctorCanAccessPatient,
};
