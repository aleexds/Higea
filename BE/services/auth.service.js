'use strict';

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const db = require('../models');
const { AppError } = require('../middlewares/error.middleware');
const emailService = require('./email.service');
const { normalizeCedulaCR } = require('../middlewares/validate.middleware');

const SALT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;

function signToken(user, roles) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET no está configurado.', 500, 'CONFIG_ERROR');
  }

  return jwt.sign(
    {
      sub: user.id,
      email: user.email || null,
      cedula: user.cedula || null,
      roles,
      tenant_id: user.tenant_id || null,
      jti: crypto.randomUUID(),
    },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

function buildCedulaCandidates(rawCedula) {
  const raw = String(rawCedula || '').trim();
  const canonical = normalizeCedulaCR(raw);
  const digitsOnly = canonical.replace(/-/g, '');
  const zeroPrefixedDash = /^\d-\d{4}-\d{4}$/.test(canonical) ? `0${canonical}` : '';
  const zeroPrefixedDigits = /^\d{9}$/.test(digitsOnly) ? `0${digitsOnly}` : '';
  return [...new Set([canonical, digitsOnly, zeroPrefixedDash, zeroPrefixedDigits, raw].filter(Boolean))];
}

async function findUserByIdentifier(identifierOrEmail, { includeRoles = false, onlyActive = false } = {}) {
  const raw = (identifierOrEmail || '').toString().trim();
  if (!raw) return null;

  const where = onlyActive ? { status: 'active' } : {};
  if (raw.includes('@')) {
    where.email = raw.toLowerCase();
  } else {
    where.cedula = { [Op.in]: buildCedulaCandidates(raw) };
  }

  return db.User.findOne({
    where,
    include: includeRoles ? [{ model: db.Role, as: 'roles', attributes: ['id', 'name'] }] : undefined,
  });
}

async function register({
  full_name,
  email,
  password,
  cedula,
  phone,
  tenant_id,
  role = 'patient',
  accept_privacy,
  accept_terms,
  ip_address,
  user_agent,
}) {
  if (!accept_privacy || !accept_terms) {
    throw new AppError(
      'Debe aceptar explícitamente la Política de Privacidad y los Términos y Condiciones (Ley N.º 8968).',
      400,
      'CONSENT_REQUIRED'
    );
  }

  const normalizedCedula = cedula ? normalizeCedulaCR(cedula) : null;
  if (!normalizedCedula) {
    throw new AppError('La cédula de identidad es obligatoria para crear tu cuenta.', 400, 'CEDULA_REQUIRED');
  }

  const existingCedula = await db.User.findOne({
    where: { cedula: { [Op.in]: buildCedulaCandidates(normalizedCedula) } },
  });
  if (existingCedula) {
    throw new AppError('Ya existe una cuenta registrada con esta cédula.', 409, 'CEDULA_EXISTS');
  }

  const normalizedEmail = email && email.trim() ? email.trim().toLowerCase() : null;
  if (normalizedEmail) {
    const existingEmail = await db.User.findOne({ where: { email: normalizedEmail } });
    if (existingEmail) {
      throw new AppError('Ya existe una cuenta registrada con este correo electrónico.', 409, 'EMAIL_EXISTS');
    }
  }

  const roleRecord = await db.Role.findOne({ where: { name: role } });
  if (!roleRecord) {
    throw new AppError(`El rol '${role}' no es válido.`, 400, 'INVALID_ROLE');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const result = await db.sequelize.transaction(async (t) => {
    const user = await db.User.create(
      {
        tenant_id: tenant_id || 1,
        full_name: full_name.trim(),
        email: normalizedEmail,
        cedula: normalizedCedula,
        phone: phone && phone.trim() ? phone.trim() : null,
        password_hash: passwordHash,
        status: 'active',
      },
      { transaction: t }
    );

    await db.UserRole.create(
      { user_id: user.id, role_id: roleRecord.id, assigned_at: new Date() },
      { transaction: t }
    );

    if (role === 'patient') {
      const mrn = `EXP-${new Date().getFullYear()}-${String(user.id).padStart(4, '0')}`;
      await db.Patient.create(
        {
          user_id: user.id,
          tenant_id: user.tenant_id,
          medical_record_number: mrn,
          clinical_status: 'stable',
          assigned_areas: null, // Sin área clínica al registrarse; solo se asigna cuando un médico lo añade
        },
        { transaction: t }
      );
    }

    const activeDocs = await db.LegalDocument.findAll({
      where: { is_active: true },
      transaction: t,
    });

    const privacyDoc = activeDocs.find((d) => d.doc_type === 'privacy_policy');
    const termsDoc = activeDocs.find((d) => d.doc_type === 'terms_of_service');

    await db.UserConsent.bulkCreate(
      [
        {
          user_id: user.id,
          legal_document_id: privacyDoc ? privacyDoc.id : null,
          consent_type: 'privacy_policy',
          accepted: true,
          ip_address: ip_address || null,
          user_agent: user_agent || null,
          accepted_at: new Date(),
        },
        {
          user_id: user.id,
          legal_document_id: termsDoc ? termsDoc.id : null,
          consent_type: 'terms_of_service',
          accepted: true,
          ip_address: ip_address || null,
          user_agent: user_agent || null,
          accepted_at: new Date(),
        },
      ],
      { transaction: t }
    );

    return user;
  });

  const roles = [role];
  const token = signToken(result, roles);

  return {
    token,
    user: {
      id: result.id,
      full_name: result.full_name,
      email: result.email,
      cedula: result.cedula,
      phone: result.phone,
      tenant_id: result.tenant_id,
      roles,
    },
  };
}

async function login({ identifier, email, password }) {
  const user = await findUserByIdentifier(identifier || email, { includeRoles: true });

  if (!user || user.status !== 'active') {
    throw new AppError('Credenciales inválidas o cuenta inactiva.', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw new AppError('Credenciales inválidas o cuenta inactiva.', 401, 'INVALID_CREDENTIALS');
  }

  await user.update({ last_login_at: new Date() });

  const roles = (user.roles || []).map((r) => r.name);
  const token = signToken(user, roles);

  return {
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      cedula: user.cedula,
      phone: user.phone,
      specialty: user.specialty,
      tenant_id: user.tenant_id,
      roles,
    },
  };
}

async function requestPasswordReset({ email, cedula }) {
  const normalizedEmail = email && String(email).trim() ? String(email).trim().toLowerCase() : '';
  const normalizedCedula = cedula ? normalizeCedulaCR(cedula) : '';

  if (!normalizedCedula) {
    throw new AppError(
      'Debes ingresar tu cédula registrada para confirmar tu identidad.',
      400,
      'MISSING_RECOVERY_FIELDS'
    );
  }

  const user = await db.User.findOne({
    where: {
      cedula: { [Op.in]: buildCedulaCandidates(normalizedCedula) },
      status: 'active',
    },
  });

  if (!user) {
    throw new AppError(
      'No encontramos una cuenta activa asociada a esa cédula registrada.',
      404,
      'ACCOUNT_NOT_MATCHED'
    );
  }

  const destinationEmail = normalizedEmail || (user.email ? String(user.email).trim().toLowerCase() : '');
  if (!destinationEmail) {
    throw new AppError(
      'Esta cuenta no tiene un correo guardado. Ingresa un correo electrónico donde quieras recibir el enlace de recuperación.',
      400,
      'MISSING_DESTINATION_EMAIL'
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await user.update({
    reset_token_hash: tokenHash,
    reset_token_expires_at: expiresAt,
  });

  const resetUrl = `${emailService.getFrontendBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;

  const delivery = await emailService.sendPasswordResetEmail({
    to: destinationEmail,
    fullName: user.full_name,
    resetUrl,
  });

  return {
    message: delivery.sent
      ? `Enviamos el enlace de recuperación a ${destinationEmail}. Revisa tu bandeja de entrada o spam (válido por 30 minutos).`
      : `Solicitud verificada para ${destinationEmail}. Configura BREVO_API_KEY o RESEND_API_KEY en el servidor para envío automático por correo.`,
    email_sent: delivery.sent,
    ...(process.env.NODE_ENV !== 'production' ? { dev_reset_url: resetUrl, expires_at: expiresAt } : {}),
  };
}

async function resetPassword({ token, new_password }) {
  const tokenHash = crypto.createHash('sha256').update(String(token || '').trim()).digest('hex');
  const user = await db.User.findOne({
    where: {
      reset_token_hash: tokenHash,
      status: 'active',
    },
  });

  if (
    !user ||
    !user.reset_token_expires_at ||
    new Date(user.reset_token_expires_at) < new Date()
  ) {
    throw new AppError('El enlace de recuperación es inválido o ya expiró. Solicita uno nuevo.', 400, 'INVALID_RESET_TOKEN');
  }

  const passwordHash = await bcrypt.hash(new_password, SALT_ROUNDS);
  await user.update({
    password_hash: passwordHash,
    reset_token_hash: null,
    reset_token_expires_at: null,
  });

  return { message: 'Contraseña restablecida correctamente.' };
}

async function changePassword({ userId, current_password, new_password }) {
  const user = await db.User.findByPk(userId);
  if (!user || user.status !== 'active') {
    throw new AppError('Usuario no encontrado o inactivo.', 404, 'USER_NOT_FOUND');
  }

  const valid = await bcrypt.compare(current_password, user.password_hash);
  if (!valid) {
    throw new AppError('La contraseña actual es incorrecta.', 401, 'INVALID_CURRENT_PASSWORD');
  }

  const sameAsOld = await bcrypt.compare(new_password, user.password_hash);
  if (sameAsOld) {
    throw new AppError('La nueva contraseña debe ser diferente a la actual.', 400, 'PASSWORD_REUSE');
  }

  const passwordHash = await bcrypt.hash(new_password, SALT_ROUNDS);
  await user.update({ password_hash: passwordHash });

  return { message: 'Contraseña actualizada correctamente.' };
}

module.exports = {
  register,
  login,
  requestPasswordReset,
  resetPassword,
  changePassword,
  signToken,
};
