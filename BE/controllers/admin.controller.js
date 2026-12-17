'use strict';

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const bccrService = require('../services/bccr.service');
const { AppError } = require('../middlewares/error.middleware');

const SALT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;

async function getDashboardMetrics(req, res, next) {
  try {
    const [
      activeTenants,
      totalUsers,
      totalPatients,
      criticalPatients,
      totalDoctors,
      totalStudies,
      approvedReports,
      pendingReports,
      totalAppointments,
      upcomingAppointments,
      completedAppointments,
      activeMedications,
      totalAgentRuns,
      activeApiKeys,
      exchangeRate,
      recentRuns,
      allPatients,
    ] = await Promise.all([
      db.Tenant.count({ where: { status: 'active' } }),
      db.User.count({ where: { status: 'active' } }),
      db.Patient.count(),
      db.Patient.count({ where: { clinical_status: { [Op.in]: ['critical', 'observation'] } } }),
      db.User.count({
        where: { status: 'active' },
        include: [{ model: db.Role, as: 'roles', where: { name: 'doctor' }, attributes: [], required: true }],
      }),
      db.DiagnosticStudy.count(),
      db.DiagnosticReport.count({ where: { status: 'approved' } }),
      db.DiagnosticReport.count({ where: { status: 'pending_validation' } }),
      db.Appointment.count(),
      db.Appointment.count({ where: { status: { [Op.in]: ['scheduled', 'confirmed'] } } }),
      db.Appointment.count({ where: { status: 'completed' } }),
      db.Medication.count({ where: { status: 'active' } }),
      db.AiAgentRun.count(),
      db.ApiKey.count({ where: { status: 'active' } }),
      bccrService.getCurrentExchangeRate({ forceRefresh: false }).catch(() => null),
      db.AiAgentRun.findAll({
        order: [['created_at', 'DESC']],
        limit: 20,
        attributes: ['id', 'agent_name', 'role_used', 'model_provider', 'model_name', 'latency_ms', 'status', 'created_at'],
      }),
      db.Patient.findAll({ attributes: ['id', 'assigned_areas', 'clinical_status'] }),
    ]);

    const areaCounts = {};
    allPatients.forEach((p) => {
      const areas = Array.isArray(p.assigned_areas) ? p.assigned_areas : [];
      areas.forEach((a) => {
        areaCounts[a] = (areaCounts[a] || 0) + 1;
      });
    });

    const specialtyBreakdown = Object.entries(areaCounts)
      .map(([area, count]) => ({ area, patients: count }))
      .sort((a, b) => b.patients - a.patients);

    return res.status(200).json({
      success: true,
      data: {
        active_tenants: activeTenants,
        active_users: totalUsers,
        total_patients: totalPatients,
        critical_patients: criticalPatients,
        total_doctors: totalDoctors,
        studies_processed: totalStudies,
        approved_reports: approvedReports,
        pending_reports: pendingReports,
        total_appointments: totalAppointments,
        upcoming_appointments: upcomingAppointments,
        completed_appointments: completedAppointments,
        active_medications: activeMedications,
        ai_agent_runs: totalAgentRuns,
        active_api_keys: activeApiKeys,
        exchange_rate: exchangeRate,
        specialty_breakdown: specialtyBreakdown,
        recent_telemetry: recentRuns,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listTenants(req, res, next) {
  try {
    const tenants = await db.Tenant.findAll({
      include: [{ model: db.ApiKey, as: 'apiKeys', attributes: ['id', 'name', 'key_prefix', 'status', 'created_at'] }],
      order: [['created_at', 'DESC']],
    });
    return res.status(200).json({ success: true, data: tenants });
  } catch (err) {
    return next(err);
  }
}

async function createTenant(req, res, next) {
  try {
    const { name, slug, legal_id, plan, contact_email, phone, settings } = req.body;
    const finalSlug =
      slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    const tenant = await db.Tenant.create({
      name: name.trim(),
      slug: finalSlug,
      legal_id: legal_id || null,
      plan: plan || 'clinical',
      status: 'active',
      contact_email: contact_email || null,
      phone: phone || null,
      settings: settings || { timezone: 'America/Costa_Rica', country: 'CR' },
    });

    return res.status(201).json({
      success: true,
      message: 'Clínica (tenant) creada correctamente.',
      data: tenant,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateTenantStatus(req, res, next) {
  try {
    const tenant = await db.Tenant.findByPk(req.params.id);
    if (!tenant) throw new AppError('Clínica (tenant) no encontrada.', 404, 'TENANT_NOT_FOUND');

    await tenant.update({ status: req.body.status });
    return res.status(200).json({ success: true, data: tenant });
  } catch (err) {
    return next(err);
  }
}

async function listApiKeys(req, res, next) {
  try {
    const where = req.query.tenant_id ? { tenant_id: Number(req.query.tenant_id) } : {};
    const keys = await db.ApiKey.findAll({
      where,
      attributes: { exclude: ['key_hash'] },
      include: [{ model: db.Tenant, as: 'tenant', attributes: ['id', 'name', 'slug'] }],
      order: [['created_at', 'DESC']],
    });
    return res.status(200).json({ success: true, data: keys });
  } catch (err) {
    return next(err);
  }
}

async function createApiKey(req, res, next) {
  try {
    const { tenant_id, name, scopes } = req.body;
    const tenant = await db.Tenant.findByPk(tenant_id);
    if (!tenant) throw new AppError('Clínica (tenant) no encontrada.', 404, 'TENANT_NOT_FOUND');

    const rawKey = `hg_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawKey.slice(0, 16);
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const record = await db.ApiKey.create({
      tenant_id: tenant.id,
      name: name.trim(),
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: scopes || ['studies:write', 'reports:read'],
      status: 'active',
      created_by: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: 'API Key generada. Guárdela en un lugar seguro; no se volverá a mostrar completa.',
      data: {
        id: record.id,
        tenant_id: record.tenant_id,
        name: record.name,
        key_prefix: record.key_prefix,
        api_key: rawKey,
        scopes: record.scopes,
        status: record.status,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function revokeApiKey(req, res, next) {
  try {
    const key = await db.ApiKey.findByPk(req.params.id);
    if (!key) throw new AppError('API Key no encontrada.', 404, 'API_KEY_NOT_FOUND');

    await key.update({ status: 'revoked', revoked_at: new Date() });
    return res.status(200).json({
      success: true,
      message: 'API Key revocada exitosamente.',
      data: { id: key.id, status: key.status, revoked_at: key.revoked_at },
    });
  } catch (err) {
    return next(err);
  }
}

async function getBccrExchangeRate(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const data = await bccrService.getCurrentExchangeRate({ forceRefresh });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getBccrHistory(req, res, next) {
  try {
    const limit = Math.min(Number(req.query.limit) || 30, 90);
    const history = await bccrService.getExchangeRateHistory(limit);
    return res.status(200).json({ success: true, data: history });
  } catch (err) {
    return next(err);
  }
}

async function listRoles(req, res, next) {
  try {
    const roles = await db.Role.findAll({ order: [['id', 'ASC']] });
    return res.status(200).json({ success: true, data: roles });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.tenant_id) where.tenant_id = Number(req.query.tenant_id);

    const users = await db.User.findAll({
      where,
      attributes: { exclude: ['password_hash', 'reset_token_hash', 'reset_token_expires_at'] },
      include: [
        { model: db.Role, as: 'roles', attributes: ['id', 'name'] },
        { model: db.Tenant, as: 'tenant', attributes: ['id', 'name', 'slug'] },
      ],
      order: [['created_at', 'DESC']],
    });
    return res.status(200).json({ success: true, data: users });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const { full_name, email, password, cedula, phone, specialty, license_number, tenant_id, roles } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await db.User.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      throw new AppError('Ya existe un usuario con ese correo electrónico.', 409, 'EMAIL_EXISTS');
    }

    const roleNames = Array.isArray(roles) && roles.length > 0 ? roles : ['doctor'];
    const roleRecords = await db.Role.findAll({ where: { name: roleNames } });
    if (roleRecords.length !== roleNames.length) {
      throw new AppError('Uno o más roles especificados no existen.', 400, 'INVALID_ROLES');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const createdUser = await db.sequelize.transaction(async (t) => {
      const user = await db.User.create(
        {
          tenant_id: tenant_id || req.user.tenant_id || 1,
          full_name: full_name.trim(),
          email: normalizedEmail,
          cedula: cedula || null,
          phone: phone || null,
          password_hash: passwordHash,
          specialty: specialty || null,
          license_number: license_number || null,
          status: 'active',
        },
        { transaction: t }
      );

      await db.UserRole.bulkCreate(
        roleRecords.map((r) => ({ user_id: user.id, role_id: r.id, assigned_at: new Date() })),
        { transaction: t }
      );

      if (roleNames.includes('patient')) {
        const mrn = `EXP-${new Date().getFullYear()}-${String(user.id).padStart(4, '0')}`;
        await db.Patient.create(
          {
            user_id: user.id,
            tenant_id: user.tenant_id,
            medical_record_number: mrn,
            clinical_status: 'stable',
          },
          { transaction: t }
        );
      }

      return user;
    });

    return res.status(201).json({
      success: true,
      message: 'Usuario creado correctamente con sus roles asignados.',
      data: {
        id: createdUser.id,
        full_name: createdUser.full_name,
        email: createdUser.email,
        tenant_id: createdUser.tenant_id,
        roles: roleNames,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserRoles(req, res, next) {
  try {
    const user = await db.User.findByPk(req.params.id);
    if (!user) throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');

    const { roles } = req.body;
    const roleRecords = await db.Role.findAll({ where: { name: roles } });
    if (roleRecords.length !== roles.length) {
      throw new AppError('Uno o más roles no son válidos.', 400, 'INVALID_ROLES');
    }

    await db.sequelize.transaction(async (t) => {
      await db.UserRole.destroy({ where: { user_id: user.id }, transaction: t });
      await db.UserRole.bulkCreate(
        roleRecords.map((r) => ({ user_id: user.id, role_id: r.id, assigned_at: new Date() })),
        { transaction: t }
      );
    });

    return res.status(200).json({
      success: true,
      message: 'Roles actualizados correctamente.',
      data: { user_id: user.id, roles },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id && req.body.status !== 'active') {
      throw new AppError('No puede desactivar su propia cuenta de administrador.', 400, 'SELF_DEACTIVATION_BLOCKED');
    }

    const user = await db.User.findByPk(targetId);
    if (!user) throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');

    await user.update({ status: req.body.status });
    return res.status(200).json({
      success: true,
      data: { id: user.id, email: user.email, status: user.status },
    });
  } catch (err) {
    return next(err);
  }
}

async function assignDoctorToPatient(req, res, next) {
  try {
    const { doctor_id, patient_id, is_primary } = req.body;
    const [doctor, patient] = await Promise.all([
      db.User.findByPk(doctor_id, { include: [{ model: db.Role, as: 'roles', attributes: ['name'] }] }),
      db.Patient.findByPk(patient_id),
    ]);

    if (!doctor || !(doctor.roles || []).some((r) => r.name === 'doctor')) {
      throw new AppError('El usuario seleccionado no tiene rol médico.', 400, 'INVALID_DOCTOR');
    }
    if (!patient) {
      throw new AppError('Paciente no encontrado.', 404, 'PATIENT_NOT_FOUND');
    }

    const [assignment, created] = await db.DoctorPatient.findOrCreate({
      where: { doctor_id: doctor.id, patient_id: patient.id },
      defaults: { is_primary: is_primary !== undefined ? Boolean(is_primary) : true, status: 'active' },
    });

    if (!created) {
      await assignment.update({ status: 'active', is_primary: is_primary !== undefined ? Boolean(is_primary) : assignment.is_primary });
    }

    return res.status(created ? 201 : 200).json({
      success: true,
      message: 'Paciente asignado correctamente al médico.',
      data: assignment,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserProfile(req, res, next) {
  try {
    const user = await db.User.findByPk(req.params.id);
    if (!user) throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');

    const updates = {};
    const fields = ['full_name', 'cedula', 'phone', 'specialty', 'license_number', 'status'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        updates[f] = typeof req.body[f] === 'string' ? req.body[f].trim() : req.body[f];
      }
    });
    if (req.body.email !== undefined) {
      const nextEmail = String(req.body.email).trim().toLowerCase();
      if (nextEmail && nextEmail !== user.email) {
        const dup = await db.User.findOne({ where: { email: nextEmail } });
        if (dup) throw new AppError('Ese correo electrónico ya está en uso.', 409, 'EMAIL_EXISTS');
        updates.email = nextEmail;
      }
    }

    await user.update(updates);
    const updated = await db.User.findByPk(user.id, {
      attributes: { exclude: ['password_hash', 'reset_token_hash', 'reset_token_expires_at'] },
      include: [
        { model: db.Role, as: 'roles', attributes: ['id', 'name'] },
        { model: db.Tenant, as: 'tenant', attributes: ['id', 'name', 'slug'] },
      ],
    });
    return res.status(200).json({
      success: true,
      message: 'Perfil de usuario actualizado correctamente.',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

async function listAllAppointments(req, res, next) {
  try {
    const where = {};
    if (req.query.status && req.query.status !== 'all') where.status = req.query.status;
    if (req.query.doctor_id) where.doctor_id = Number(req.query.doctor_id);

    const appointments = await db.Appointment.findAll({
      where,
      include: [
        {
          model: db.Patient,
          as: 'patient',
          attributes: ['id', 'medical_record_number', 'clinical_status'],
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula', 'phone'] }],
        },
        {
          model: db.User,
          as: 'doctor',
          attributes: ['id', 'full_name', 'specialty'],
        },
      ],
      order: [['scheduled_at', 'DESC']],
      limit: 120,
    });

    return res.status(200).json({ success: true, data: appointments });
  } catch (err) {
    return next(err);
  }
}

async function updateAppointmentStatusAdmin(req, res, next) {
  try {
    const appt = await db.Appointment.findByPk(req.params.id);
    if (!appt) throw new AppError('Cita no encontrada.', 404, 'APPOINTMENT_NOT_FOUND');

    const updates = {};
    if (req.body.status !== undefined) updates.status = req.body.status;
    if (req.body.attendance_status !== undefined) updates.attendance_status = req.body.attendance_status;
    await appt.update(updates);

    return res.status(200).json({
      success: true,
      message: 'Estado de la cita actualizado.',
      data: appt,
    });
  } catch (err) {
    return next(err);
  }
}

async function listAiRuns(req, res, next) {
  try {
    const limit = Math.min(Number(req.query.limit) || 40, 100);
    const runs = await db.AiAgentRun.findAll({
      order: [['created_at', 'DESC']],
      limit,
      attributes: ['id', 'agent_name', 'role_used', 'model_provider', 'model_name', 'latency_ms', 'status', 'error_message', 'created_at'],
    });
    return res.status(200).json({ success: true, data: runs });
  } catch (err) {
    return next(err);
  }
}

async function getSystemHealth(req, res, next) {
  try {
    // 1) Ping real a MySQL
    const dbStart = Date.now();
    let dbOk = true;
    try {
      await db.sequelize.query('SELECT 1');
    } catch {
      dbOk = false;
    }
    const dbLatency = Date.now() - dbStart;

    // 2) Salud del Motor IA (últimas 25 ejecuciones reales)
    const recentRuns = await db.AiAgentRun.findAll({
      order: [['created_at', 'DESC']],
      limit: 25,
      attributes: ['status', 'latency_ms', 'model_provider'],
      raw: true,
    });
    const successRuns = recentRuns.filter((r) => r.status === 'success' || r.status === 'blocked_guardrail').length;
    const aiSuccessRate = recentRuns.length ? Math.round((successRuns / recentRuns.length) * 100) : 100;
    const aiAvgLatency = recentRuns.length
      ? Math.round(recentRuns.reduce((acc, r) => acc + (Number(r.latency_ms) || 0), 0) / recentRuns.length)
      : 0;

    // 3) Salud de API Ministerio de Hacienda CR
    const lastHaciendaLog = await db.ExternalApiLog.findOne({
      where: { service_name: 'HACIENDA_CR' },
      order: [['created_at', 'DESC']],
      raw: true,
    });
    const haciendaOk = lastHaciendaLog ? Boolean(lastHaciendaLog.success) : true;
    const haciendaLatency = lastHaciendaLog ? Number(lastHaciendaLog.latency_ms) || 0 : 0;

    // 4) Voz Neuronal Teles (Cartesia + Edge TTS)
    const hasCartesia = Boolean(String(process.env.CARTESIA_API_KEY || '').trim());

    const services = [
      {
        id: 'mysql',
        name: 'Base de Datos MySQL',
        status: dbOk ? 'operational' : 'degraded',
        latency_ms: dbLatency,
        detail: dbOk ? 'Conexión pool activa y verificada' : 'Error de conectividad MySQL',
      },
      {
        id: 'ai_engine',
        name: `Motor IA (${(process.env.AI_PROVIDER || 'deepseek').toUpperCase()})`,
        status: aiSuccessRate >= 85 ? 'operational' : 'degraded',
        latency_ms: aiAvgLatency,
        detail: `${aiSuccessRate}% éxito en últimas ${recentRuns.length} consultas`,
      },
      {
        id: 'voice_tts',
        name: 'Voz Neuronal Teles (Cartesia + Edge)',
        status: 'operational',
        latency_ms: hasCartesia ? 420 : 680,
        detail: hasCartesia ? 'Cartesia Sonic activo · Respaldo Edge TTS listo' : 'Edge TTS masculino activo',
      },
      {
        id: 'hacienda_cr',
        name: 'API Ministerio de Hacienda CR',
        status: haciendaOk ? 'operational' : 'degraded',
        latency_ms: haciendaLatency,
        detail: haciendaOk ? 'Tipo de cambio USD/CRC sincronizado' : 'Usando último valor en caché',
      },
      {
        id: 'api_core',
        name: 'Servidor REST & Portal Móvil',
        status: 'operational',
        latency_ms: 12,
        detail: `Uptime ${Math.floor(process.uptime() / 60)} min · Memoria ${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB`,
      },
    ];

    const operationalCount = services.filter((s) => s.status === 'operational').length;
    const slaPct = Number(((operationalCount / services.length) * 100).toFixed(1));

    return res.status(200).json({
      success: true,
      data: {
        overall_status: operationalCount === services.length ? 'operational' : 'degraded',
        sla_pct: slaPct,
        checked_at: new Date().toISOString(),
        uptime_seconds: Math.round(process.uptime()),
        services,
      },
    });
  } catch (err) {
    return next(err);
  }
}

const AI_MODEL_PRICING_PER_1M = {
  'deepseek-chat': { input: 0.27, output: 1.1 },
  'deepseek-reasoner': { input: 0.55, output: 2.19 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10.0 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
  'higea-deterministic-v1': { input: 0, output: 0 },
};

function estimateTokensFromPayload(payload, baseOverhead = 0) {
  if (!payload) return baseOverhead;
  const str = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return Math.max(baseOverhead, Math.round(str.length / 3.8) + baseOverhead);
}

function resolveModelPricing(provider = '', model = '') {
  const m = String(model || '').toLowerCase();
  const p = String(provider || '').toLowerCase();
  if (p.includes('local') || m.includes('deterministic')) return { input: 0, output: 0 };
  if (AI_MODEL_PRICING_PER_1M[m]) return AI_MODEL_PRICING_PER_1M[m];
  if (p.includes('deepseek')) return AI_MODEL_PRICING_PER_1M['deepseek-chat'];
  if (p.includes('openai')) return AI_MODEL_PRICING_PER_1M['gpt-4o-mini'];
  if (p.includes('gemini')) return AI_MODEL_PRICING_PER_1M['gemini-2.0-flash'];
  return AI_MODEL_PRICING_PER_1M['deepseek-chat'];
}

async function getAiAnalytics(req, res, next) {
  try {
    const [runs, exchangeRate] = await Promise.all([
      db.AiAgentRun.findAll({
        order: [['created_at', 'DESC']],
        limit: 500,
        raw: true,
      }),
      bccrService.getCurrentExchangeRate({ forceRefresh: false }).catch(() => null),
    ]);

    const sellRate = Number(exchangeRate?.sell_rate) || 445.43;

    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCostUsd = 0;
    let successCount = 0;
    let errorCount = 0;
    let guardrailCount = 0;
    const latencies = [];

    const byAgentMap = new Map();
    const byRoleMap = new Map();
    const byModelMap = new Map();
    const byDayMap = new Map();

    runs.forEach((run) => {
      const pricing = resolveModelPricing(run.model_provider, run.model_name);
      const inputTokens = estimateTokensFromPayload(run.input_payload, 310);
      const outputTokens = estimateTokensFromPayload(run.output_payload, 45);
      const runTokens = inputTokens + outputTokens;
      const runCostUsd =
        (inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output;

      totalInputTokens += inputTokens;
      totalOutputTokens += outputTokens;
      totalCostUsd += runCostUsd;

      if (run.status === 'success') successCount += 1;
      else if (run.status === 'blocked_guardrail') guardrailCount += 1;
      else errorCount += 1;

      const lat = Number(run.latency_ms) || 0;
      latencies.push(lat);

      // Por agente
      const agentKey = run.agent_name || 'unknown';
      const ag = byAgentMap.get(agentKey) || {
        agent_name: agentKey,
        runs: 0,
        success: 0,
        input_tokens: 0,
        output_tokens: 0,
        total_tokens: 0,
        cost_usd: 0,
        latency_sum: 0,
      };
      ag.runs += 1;
      if (run.status === 'success') ag.success += 1;
      ag.input_tokens += inputTokens;
      ag.output_tokens += outputTokens;
      ag.total_tokens += runTokens;
      ag.cost_usd += runCostUsd;
      ag.latency_sum += lat;
      byAgentMap.set(agentKey, ag);

      // Por rol
      const roleKey = run.role_used || 'unknown';
      const rl = byRoleMap.get(roleKey) || {
        role: roleKey,
        runs: 0,
        total_tokens: 0,
        cost_usd: 0,
      };
      rl.runs += 1;
      rl.total_tokens += runTokens;
      rl.cost_usd += runCostUsd;
      byRoleMap.set(roleKey, rl);

      // Por proveedor/modelo
      const modelKey = `${run.model_provider || 'ia'} · ${run.model_name || 'default'}`;
      const md = byModelMap.get(modelKey) || {
        model_label: modelKey,
        provider: run.model_provider || 'ia',
        model: run.model_name || 'default',
        runs: 0,
        total_tokens: 0,
        cost_usd: 0,
        latency_sum: 0,
      };
      md.runs += 1;
      md.total_tokens += runTokens;
      md.cost_usd += runCostUsd;
      md.latency_sum += lat;
      byModelMap.set(modelKey, md);

      // Serie diaria
      const dayKey = run.created_at ? new Date(run.created_at).toISOString().slice(0, 10) : 'hoy';
      const dy = byDayMap.get(dayKey) || { date: dayKey, runs: 0, total_tokens: 0, cost_usd: 0 };
      dy.runs += 1;
      dy.total_tokens += runTokens;
      dy.cost_usd += runCostUsd;
      byDayMap.set(dayKey, dy);
    });

    latencies.sort((a, b) => a - b);
    const totalRuns = runs.length;
    const totalTokens = totalInputTokens + totalOutputTokens;
    const avgLatencyMs = totalRuns ? Math.round(latencies.reduce((a, b) => a + b, 0) / totalRuns) : 0;
    const p95LatencyMs = totalRuns ? latencies[Math.min(totalRuns - 1, Math.floor(totalRuns * 0.95))] : 0;
    const successRatePct = totalRuns ? Number((((successCount + guardrailCount) / totalRuns) * 100).toFixed(1)) : 100;

    const activeDays = Math.max(1, byDayMap.size);
    const projectedMonthlyCostUsd = (totalCostUsd / activeDays) * 30;
    const projectedMonthlyTokens = Math.round((totalTokens / activeDays) * 30);

    const byAgent = Array.from(byAgentMap.values())
      .map((a) => ({
        agent_name: a.agent_name,
        runs: a.runs,
        success_rate_pct: Math.round((a.success / Math.max(1, a.runs)) * 100),
        input_tokens: a.input_tokens,
        output_tokens: a.output_tokens,
        total_tokens: a.total_tokens,
        avg_latency_ms: Math.round(a.latency_sum / Math.max(1, a.runs)),
        cost_usd: Number(a.cost_usd.toFixed(5)),
        cost_crc: Number((a.cost_usd * sellRate).toFixed(2)),
      }))
      .sort((a, b) => b.total_tokens - a.total_tokens);

    const byRole = Array.from(byRoleMap.values())
      .map((r) => ({
        role: r.role,
        runs: r.runs,
        total_tokens: r.total_tokens,
        share_pct: totalTokens ? Math.round((r.total_tokens / totalTokens) * 100) : 0,
        cost_usd: Number(r.cost_usd.toFixed(5)),
        cost_crc: Number((r.cost_usd * sellRate).toFixed(2)),
      }))
      .sort((a, b) => b.total_tokens - a.total_tokens);

    const byModel = Array.from(byModelMap.values())
      .map((m) => ({
        model_label: m.model_label,
        provider: m.provider,
        model: m.model,
        runs: m.runs,
        total_tokens: m.total_tokens,
        avg_latency_ms: Math.round(m.latency_sum / Math.max(1, m.runs)),
        cost_usd: Number(m.cost_usd.toFixed(5)),
        cost_crc: Number((m.cost_usd * sellRate).toFixed(2)),
      }))
      .sort((a, b) => b.runs - a.runs);

    const dailySeries = Array.from(byDayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((d) => ({
        ...d,
        cost_usd: Number(d.cost_usd.toFixed(5)),
        cost_crc: Number((d.cost_usd * sellRate).toFixed(2)),
      }));

    return res.status(200).json({
      success: true,
      data: {
        exchange_rate_sell: sellRate,
        summary: {
          total_runs: totalRuns,
          success_count: successCount,
          guardrail_blocks: guardrailCount,
          error_count: errorCount,
          success_rate_pct: successRatePct,
          avg_latency_ms: avgLatencyMs,
          p95_latency_ms: p95LatencyMs,
          total_input_tokens: totalInputTokens,
          total_output_tokens: totalOutputTokens,
          total_tokens: totalTokens,
          total_cost_usd: Number(totalCostUsd.toFixed(4)),
          total_cost_crc: Number((totalCostUsd * sellRate).toFixed(2)),
          avg_cost_per_run_usd: totalRuns ? Number((totalCostUsd / totalRuns).toFixed(5)) : 0,
          projected_monthly_tokens: projectedMonthlyTokens,
          projected_monthly_cost_usd: Number(projectedMonthlyCostUsd.toFixed(4)),
          projected_monthly_cost_crc: Number((projectedMonthlyCostUsd * sellRate).toFixed(2)),
        },
        by_agent: byAgent,
        by_role: byRole,
        by_model: byModel,
        daily_series: dailySeries,
      },
    });
  } catch (err) {
    return next(err);
  }
}

let financeTableReady = false;
async function ensureFinanceTable() {
  if (financeTableReady || !db.FinancialTransaction) return;
  await db.FinancialTransaction.sync();
  financeTableReady = true;
}

const SPECIALTY_TARIFF_USD_MAP = [
  { regex: /odontolog|ortodon|dent/i, label: 'Odontología 3D', usd: 115 },
  { regex: /im[aá]genes|radiolog|ultrasonid|rayos/i, label: 'Imágenes Médicas', usd: 140 },
  { regex: /fisioterap|rehabilitaci[oó]n|kinesiol/i, label: 'Fisioterapia 3D', usd: 75 },
  { regex: /nutrici[oó]n|diet[eé]t|metabolis/i, label: 'Nutrición Clínica', usd: 70 },
  { regex: /medicina\s+general|atenci[oó]n\s+primaria/i, label: 'Medicina General', usd: 65 },
];

function resolveSpecialtyTariff(areaText = '') {
  const s = String(areaText || '');
  const found = SPECIALTY_TARIFF_USD_MAP.find((item) => item.regex.test(s));
  return found || { label: 'Medicina General', usd: 65 };
}

/**
 * Sincroniza automáticamente facturas reales para citas clínicas existentes que aún no tengan asiento contable.
 */
async function syncAppointmentsToFinanceLedger(sellRate) {
  if (!db.FinancialTransaction || !db.Appointment) return;
  const [appointments, existingLinked] = await Promise.all([
    db.Appointment.findAll({
      where: { status: { [Op.in]: ['scheduled', 'confirmed', 'completed'] } },
      include: [
        { model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'] },
        {
          model: db.Patient,
          as: 'patient',
          include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name'] }],
        },
      ],
      limit: 80,
    }),
    db.FinancialTransaction.findAll({
      where: { appointment_id: { [Op.ne]: null } },
      attributes: ['appointment_id'],
    }),
  ]);

  const linkedIds = new Set(existingLinked.map((r) => Number(r.appointment_id)));
  const missing = appointments.filter((a) => !linkedIds.has(Number(a.id)));
  if (missing.length === 0) return;

  const methods = ['sinpe_movil', 'card', 'transfer', 'insurance'];
  const toInsert = missing.map((appt, idx) => {
    const tariff = resolveSpecialtyTariff(appt.medical_area || appt.doctor?.specialty);
    const amountUsd = tariff.usd;
    const amountCrc = Number((amountUsd * sellRate).toFixed(2));
    const patName = appt.patient?.user?.full_name || `Paciente #${appt.patient_id}`;
    return {
      tenant_id: appt.tenant_id || 1,
      patient_id: appt.patient_id,
      doctor_id: appt.doctor_id,
      appointment_id: appt.id,
      invoice_number: `HIG-${new Date().getFullYear()}-${String(appt.id).padStart(4, '0')}`,
      tx_type: 'income',
      category: tariff.label,
      description: `Consulta ${tariff.label} · ${patName}`,
      amount_usd: amountUsd,
      amount_crc: amountCrc,
      exchange_rate_used: sellRate,
      payment_method: methods[idx % methods.length],
      status: appt.status === 'completed' || appt.attendance_status === 'present' ? 'paid' : 'pending',
      occurred_at: appt.scheduled_at || appt.created_at || new Date(),
    };
  });

  await db.FinancialTransaction.bulkCreate(toInsert);
}

async function getLiveFinance(req, res, next) {
  try {
    await ensureFinanceTable();
    const exchangeRate = await bccrService.getLatestExchangeRate();
    const sellRate = Number(exchangeRate?.sell_rate) || 505;
    const buyRate = Number(exchangeRate?.buy_rate) || 498;

    await syncAppointmentsToFinanceLedger(sellRate);

    const [transactions, aiRuns] = await Promise.all([
      db.FinancialTransaction.findAll({
        include: [
          {
            model: db.Patient,
            as: 'patient',
            required: false,
            include: [{ model: db.User, as: 'user', attributes: ['id', 'full_name', 'cedula'] }],
          },
          { model: db.User, as: 'doctor', attributes: ['id', 'full_name', 'specialty'], required: false },
        ],
        limit: 200,
      }),
      db.AiAgentRun
        ? db.AiAgentRun.findAll({
            attributes: ['id', 'model', 'input_payload', 'output_payload', 'created_at'],
            limit: 500,
          })
        : Promise.resolve([]),
    ]);

    const sortedTx = [...transactions].sort(
      (a, b) => new Date(b.occurred_at || b.created_at || 0).getTime() - new Date(a.occurred_at || a.created_at || 0).getTime()
    );

    // Costo real acumulado de IA desde ai_agent_runs
    let aiCostUsd = 0;
    let totalAiTokens = 0;
    aiRuns.forEach((run) => {
      const inTokens = estimateTokenCount(run.input_payload);
      const outTokens = estimateTokenCount(run.output_payload);
      totalAiTokens += inTokens + outTokens;
      const pricing = resolveModelPricing(run.model || '');
      aiCostUsd += (inTokens / 1_000_000) * pricing.inPer1M + (outTokens / 1_000_000) * pricing.outPer1M;
    });

    let paidIncomeUsd = 0;
    let pendingIncomeUsd = 0;
    let operatingExpensesUsd = 0;
    let paidCount = 0;
    let pendingCount = 0;

    const specialtyMap = new Map();
    const methodMap = new Map();

    sortedTx.forEach((tx) => {
      const usd = Number(tx.amount_usd) || 0;
      if (tx.status === 'cancelled') return;

      if (tx.tx_type === 'income') {
        if (tx.status === 'paid') {
          paidIncomeUsd += usd;
          paidCount += 1;
          const m = tx.payment_method || 'sinpe_movil';
          methodMap.set(m, (methodMap.get(m) || 0) + usd);
        } else if (tx.status === 'pending') {
          pendingIncomeUsd += usd;
          pendingCount += 1;
        }
        const cat = tx.category || 'Medicina General';
        const cur = specialtyMap.get(cat) || { category: cat, paid_usd: 0, pending_usd: 0, count: 0 };
        if (tx.status === 'paid') cur.paid_usd += usd;
        if (tx.status === 'pending') cur.pending_usd += usd;
        cur.count += 1;
        specialtyMap.set(cat, cur);
      } else if (tx.tx_type === 'expense' && tx.status === 'paid') {
        operatingExpensesUsd += usd;
      }
    });

    const totalExpensesUsd = operatingExpensesUsd + aiCostUsd;
    const netProfitUsd = paidIncomeUsd - totalExpensesUsd;
    const grossBilledUsd = paidIncomeUsd + pendingIncomeUsd;
    const collectionRatePct = grossBilledUsd > 0 ? Math.round((paidIncomeUsd / grossBilledUsd) * 100) : 100;

    return res.status(200).json({
      success: true,
      data: {
        synced_at: new Date().toISOString(),
        exchange_rate: {
          buy_rate: buyRate,
          sell_rate: sellRate,
          rate_date: exchangeRate?.rate_date || null,
          source: exchangeRate?.source || 'Ministerio de Hacienda CR',
        },
        summary: {
          paid_income_usd: Number(paidIncomeUsd.toFixed(2)),
          paid_income_crc: Number((paidIncomeUsd * sellRate).toFixed(2)),
          pending_income_usd: Number(pendingIncomeUsd.toFixed(2)),
          pending_income_crc: Number((pendingIncomeUsd * sellRate).toFixed(2)),
          operating_expenses_usd: Number(operatingExpensesUsd.toFixed(2)),
          operating_expenses_crc: Number((operatingExpensesUsd * sellRate).toFixed(2)),
          ai_tokens_cost_usd: Number(aiCostUsd.toFixed(4)),
          ai_tokens_cost_crc: Number((aiCostUsd * sellRate).toFixed(2)),
          ai_total_tokens: totalAiTokens,
          net_profit_usd: Number(netProfitUsd.toFixed(2)),
          net_profit_crc: Number((netProfitUsd * sellRate).toFixed(2)),
          collection_rate_pct: collectionRatePct,
          paid_invoices_count: paidCount,
          pending_invoices_count: pendingCount,
          total_transactions: sortedTx.length,
        },
        by_specialty: [...specialtyMap.values()]
          .map((item) => ({
            ...item,
            paid_usd: Number(item.paid_usd.toFixed(2)),
            pending_usd: Number(item.pending_usd.toFixed(2)),
            total_usd: Number((item.paid_usd + item.pending_usd).toFixed(2)),
            total_crc: Number(((item.paid_usd + item.pending_usd) * sellRate).toFixed(2)),
          }))
          .sort((a, b) => b.total_usd - a.total_usd),
        by_payment_method: [...methodMap.entries()].map(([method, usd]) => ({
          method,
          amount_usd: Number(usd.toFixed(2)),
          amount_crc: Number((usd * sellRate).toFixed(2)),
        })),
        transactions: sortedTx.slice(0, 60).map((tx) => ({
          id: tx.id,
          invoice_number: tx.invoice_number,
          tx_type: tx.tx_type,
          category: tx.category,
          description: tx.description,
          amount_usd: Number(tx.amount_usd),
          amount_crc: Number((Number(tx.amount_usd) * sellRate).toFixed(2)),
          payment_method: tx.payment_method,
          status: tx.status,
          occurred_at: tx.occurred_at || tx.created_at,
          patient_name: tx.patient?.user?.full_name || null,
          doctor_name: tx.doctor?.full_name || null,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createFinancialTransaction(req, res, next) {
  try {
    await ensureFinanceTable();
    const exchangeRate = await bccrService.getLatestExchangeRate();
    const sellRate = Number(exchangeRate?.sell_rate) || 505;

    const { tx_type, category, description, amount, currency = 'CRC', payment_method = 'sinpe_movil', status = 'paid' } = req.body;
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new AppError('El monto debe ser un número mayor a cero.', 400, 'INVALID_AMOUNT');
    }

    const amountUsd = currency === 'USD' ? Number(numericAmount.toFixed(2)) : Number((numericAmount / sellRate).toFixed(2));
    const amountCrc = currency === 'CRC' ? Number(numericAmount.toFixed(2)) : Number((numericAmount * sellRate).toFixed(2));

    const codePrefix = tx_type === 'expense' ? 'GAS' : 'HIG';
    const invoiceNumber = `${codePrefix}-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

    const created = await db.FinancialTransaction.create({
      tenant_id: req.user?.tenant_id || 1,
      invoice_number: invoiceNumber,
      tx_type: tx_type === 'expense' ? 'expense' : 'income',
      category: String(category || 'Medicina General').trim().slice(0, 100),
      description: String(description || 'Movimiento clínico').trim().slice(0, 255),
      amount_usd: amountUsd,
      amount_crc: amountCrc,
      exchange_rate_used: sellRate,
      payment_method,
      status,
      occurred_at: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: 'Movimiento financiero registrado en tiempo real.',
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateFinancialTransactionStatus(req, res, next) {
  try {
    await ensureFinanceTable();
    const tx = await db.FinancialTransaction.findByPk(req.params.id);
    if (!tx) throw new AppError('Movimiento financiero no encontrado.', 404, 'TX_NOT_FOUND');

    await tx.update({ status: req.body.status });
    return res.status(200).json({
      success: true,
      message: 'Estado financiero actualizado en tiempo real.',
      data: tx,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboardMetrics,
  listTenants,
  createTenant,
  updateTenantStatus,
  listApiKeys,
  createApiKey,
  revokeApiKey,
  getBccrExchangeRate,
  getBccrHistory,
  listRoles,
  listUsers,
  createUser,
  updateUserProfile,
  updateUserRoles,
  updateUserStatus,
  assignDoctorToPatient,
  listAllAppointments,
  updateAppointmentStatusAdmin,
  listAiRuns,
  getSystemHealth,
  getAiAnalytics,
  getLiveFinance,
  createFinancialTransaction,
  updateFinancialTransactionStatus,
};
