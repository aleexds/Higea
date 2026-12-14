'use strict';

const db = require('../models');
const authService = require('../services/auth.service');
const { revokeToken } = require('../middlewares/auth.middleware');
const { generateCaptchaChallenge, verifyCaptchaChallenge } = require('../services/captcha.service');
const totpService = require('../services/totp.service');
const { AppError } = require('../middlewares/error.middleware');

let twoFactorTableReady = false;
async function ensureTwoFactorTable() {
  if (twoFactorTableReady || !db.UserTwoFactor) return;
  await db.UserTwoFactor.sync();
  twoFactorTableReady = true;
}

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutos de bloqueo tras 5 intentos fallidos
const failedLoginStore = new Map(); // key -> { count, lockedUntil }

function getLoginAttemptKey(req) {
  const id = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
  const ip = req.ip || req.connection?.remoteAddress || 'unknown';
  return `${id}|${ip}`;
}

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000, // 8 horas
  };
}

function setSessionCookie(res, token) {
  if (token) {
    res.cookie('higea_session', token, getCookieOptions());
  }
}

function clearSessionCookie(res) {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('higea_session', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
}

async function getCaptcha(req, res, next) {
  try {
    const challenge = generateCaptchaChallenge();
    return res.status(200).json({ success: true, data: challenge });
  } catch (err) {
    return next(err);
  }
}

async function register(req, res, next) {
  try {
    verifyCaptchaChallenge({
      captcha_token: req.body.captcha_token,
      captcha_answer: req.body.captcha_answer,
    });

    if (req.body.accept_privacy !== true || req.body.accept_terms !== true) {
      throw new AppError(
        'Debes aceptar expresamente el Consentimiento Informado (Ley N.º 8968) y los Términos de Uso para registrarte.',
        400,
        'CONSENT_REQUIRED'
      );
    }

    const { role: _ignoredRole, roles: _ignoredRoles, status: _ignoredStatus, ...safeBody } = req.body;
    const data = await authService.register({
      ...safeBody,
      role: 'patient', // Registro público siempre restringido a paciente
      ip_address: req.ip,
      user_agent: req.get('user-agent'),
    });

    setSessionCookie(res, data?.token);

    return res.status(201).json({
      success: true,
      message: 'Cuenta registrada exitosamente con consentimiento informado Ley N.º 8968.',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  const attemptKey = getLoginAttemptKey(req);
  const now = Date.now();
  const record = failedLoginStore.get(attemptKey);

  if (record?.lockedUntil && now < record.lockedUntil) {
    const minsLeft = Math.max(1, Math.ceil((record.lockedUntil - now) / 60000));
    return res.status(423).json({
      success: false,
      code: 'ACCOUNT_LOCKED',
      locked_minutes: minsLeft,
      message: `Inicio de sesión bloqueado temporalmente por seguridad tras ${MAX_FAILED_LOGINS} intentos fallidos. Intenta nuevamente en ${minsLeft} minuto(s).`,
    });
  }

  try {
    verifyCaptchaChallenge({
      captcha_token: req.body.captcha_token,
      captcha_answer: req.body.captcha_answer,
    });

    const data = await authService.login(req.body);
    failedLoginStore.delete(attemptKey);

    // Verificar si el usuario tiene 2FA (Google Authenticator) activado
    await ensureTwoFactorTable();
    const tfaRecord = data?.user?.id
      ? await db.UserTwoFactor.findOne({ where: { user_id: data.user.id, enabled: true } })
      : null;

    if (tfaRecord) {
      const pending_2fa_token = totpService.signPending2faToken(data.user.id);
      return res.status(200).json({
        success: true,
        message: 'Ingresa el código de 6 dígitos de Google Authenticator para completar el acceso.',
        data: {
          requires_2fa: true,
          pending_2fa_token,
          user: {
            full_name: data.user.full_name,
            email: data.user.email,
          },
        },
      });
    }

    setSessionCookie(res, data?.token);

    return res.status(200).json({
      success: true,
      message: 'Inicio de sesión exitoso.',
      data,
    });
  } catch (err) {
    // Incrementar contador solo si fallaron credenciales (no por error de captcha)
    if (err?.code === 'INVALID_CREDENTIALS' || err?.statusCode === 401) {
      const nextCount = (record?.count || 0) + 1;
      if (nextCount >= MAX_FAILED_LOGINS) {
        failedLoginStore.set(attemptKey, { count: nextCount, lockedUntil: now + LOCKOUT_MS });
        return res.status(423).json({
          success: false,
          code: 'ACCOUNT_LOCKED',
          locked_minutes: 15,
          message: `Demasiados intentos fallidos (${MAX_FAILED_LOGINS}/${MAX_FAILED_LOGINS}). Acceso bloqueado durante 15 minutos por seguridad.`,
        });
      }
      failedLoginStore.set(attemptKey, { count: nextCount, lockedUntil: null });
      const remaining = MAX_FAILED_LOGINS - nextCount;
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        attempts_remaining: remaining,
        message:
          remaining <= 2
            ? `Credenciales inválidas. Te quedan ${remaining} intento(s) antes del bloqueo temporal de 15 minutos.`
            : err.message || 'Credenciales inválidas.',
      });
    }
    return next(err);
  }
}

async function logout(req, res) {
  if (req.user?.jti) {
    revokeToken(req.user.jti, req.user.exp);
  }
  clearSessionCookie(res);
  return res.status(200).json({
    success: true,
    message: 'Sesión cerrada, cookie limpiada y token revocado correctamente.',
  });
}

async function changePassword(req, res, next) {
  try {
    const data = await authService.changePassword({
      userId: req.user.id,
      current_password: req.body.current_password,
      new_password: req.body.new_password,
    });
    if (req.user?.jti) {
      revokeToken(req.user.jti, req.user.exp);
    }
    clearSessionCookie(res);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await db.User.findByPk(req.user.id, {
      attributes: { exclude: ['password_hash', 'reset_token_hash', 'reset_token_expires_at'] },
      include: [
        { model: db.Role, as: 'roles', attributes: ['id', 'name'] },
        { model: db.Tenant, as: 'tenant', attributes: ['id', 'name', 'slug', 'plan'] },
      ],
    });
    return res.status(200).json({ success: true, data: user });
  } catch (err) {
    return next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const captchaCheck = captchaService.verifyCaptcha({
      token: req.body?.captcha_token,
      answer: req.body?.captcha_answer,
    });
    if (!captchaCheck.ok) {
      return next(new AppError(captchaCheck.reason, 400, 'INVALID_CAPTCHA'));
    }

    const data = await authService.requestPasswordReset({
      email: req.body?.email,
      cedula: req.body?.cedula,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const data = await authService.resetPassword(req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getTwoFactorStatus(req, res, next) {
  try {
    await ensureTwoFactorTable();
    const rec = await db.UserTwoFactor.findOne({ where: { user_id: req.user.id } });
    return res.status(200).json({
      success: true,
      data: {
        enabled: Boolean(rec?.enabled),
        verified_at: rec?.verified_at || null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function setupTwoFactor(req, res, next) {
  try {
    await ensureTwoFactorTable();
    const user = await db.User.findByPk(req.user.id, { attributes: ['id', 'email', 'cedula', 'full_name'] });
    if (!user) throw new AppError('Usuario no encontrado.', 404, 'USER_NOT_FOUND');

    const plainSecret = totpService.generateTotpSecret();
    const encrypted = totpService.encryptTotpSecret(plainSecret);
    const existing = await db.UserTwoFactor.findOne({ where: { user_id: user.id } });

    if (existing) {
      await existing.update({ secret_encrypted: encrypted, enabled: false, verified_at: null });
    } else {
      await db.UserTwoFactor.create({
        user_id: user.id,
        secret_encrypted: encrypted,
        enabled: false,
      });
    }

    const accountLabel = user.email || user.cedula || user.full_name;
    const otpauth_url = totpService.buildOtpAuthUri({
      secret: plainSecret,
      accountLabel,
      issuer: 'Higea Clinical',
    });

    return res.status(200).json({
      success: true,
      data: {
        otpauth_url,
        manual_secret: plainSecret,
        issuer: 'Higea Clinical',
        account: accountLabel,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyTwoFactorSetup(req, res, next) {
  try {
    await ensureTwoFactorTable();
    const rec = await db.UserTwoFactor.findOne({ where: { user_id: req.user.id } });
    if (!rec) {
      throw new AppError('Primero inicia la configuración de Google Authenticator.', 400, 'TOTP_NOT_INITIALIZED');
    }

    const plainSecret = totpService.decryptTotpSecret(rec.secret_encrypted);
    const valid = totpService.verifyTotpCode(plainSecret, req.body.code, 1);
    if (!valid) {
      throw new AppError('Código de 6 dígitos incorrecto o expirado. Verifica la hora en Google Authenticator.', 400, 'INVALID_TOTP_CODE');
    }

    const now = new Date();
    await rec.update({ enabled: true, verified_at: now });
    await db.User.update({ two_factor_enabled: true }, { where: { id: req.user.id } });

    return res.status(200).json({
      success: true,
      message: 'Autenticación en dos pasos (Google Authenticator) activada correctamente.',
      data: { enabled: true, verified_at: now },
    });
  } catch (err) {
    return next(err);
  }
}

async function disableTwoFactor(req, res, next) {
  try {
    await ensureTwoFactorTable();
    const rec = await db.UserTwoFactor.findOne({ where: { user_id: req.user.id, enabled: true } });
    if (!rec) {
      throw new AppError('La autenticación en dos pasos no está activa.', 400, 'TOTP_NOT_ENABLED');
    }

    const plainSecret = totpService.decryptTotpSecret(rec.secret_encrypted);
    const valid = totpService.verifyTotpCode(plainSecret, req.body.code, 1);
    if (!valid) {
      throw new AppError('Código de 6 dígitos incorrecto. Debes confirmar con Google Authenticator para desactivar 2FA.', 400, 'INVALID_TOTP_CODE');
    }

    await rec.update({ enabled: false, verified_at: null });
    await db.User.update({ two_factor_enabled: false }, { where: { id: req.user.id } });

    return res.status(200).json({
      success: true,
      message: 'Autenticación en dos pasos desactivada.',
      data: { enabled: false },
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyTwoFactorLogin(req, res, next) {
  try {
    await ensureTwoFactorTable();
    const userId = totpService.verifyPending2faToken(req.body.pending_2fa_token);
    const rec = await db.UserTwoFactor.findOne({ where: { user_id: userId, enabled: true } });
    if (!rec) {
      throw new AppError('Configuración 2FA no encontrada.', 400, 'TOTP_NOT_ENABLED');
    }

    const plainSecret = totpService.decryptTotpSecret(rec.secret_encrypted);
    const valid = totpService.verifyTotpCode(plainSecret, req.body.code, 1);
    if (!valid) {
      throw new AppError('Código de Google Authenticator incorrecto. Intenta nuevamente.', 401, 'INVALID_TOTP_CODE');
    }

    const user = await db.User.findByPk(userId, {
      attributes: { exclude: ['password_hash', 'reset_token_hash', 'reset_token_expires_at'] },
      include: [
        { model: db.Role, as: 'roles', attributes: ['id', 'name'] },
        { model: db.Tenant, as: 'tenant', attributes: ['id', 'name', 'slug', 'plan'] },
      ],
    });
    if (!user || user.status !== 'active') {
      throw new AppError('Cuenta no disponible o inactiva.', 403, 'ACCOUNT_INACTIVE');
    }

    const roles = (user.roles || []).map((r) => r.name);
    const token = authService.signToken(user, roles);
    setSessionCookie(res, token);

    return res.status(200).json({
      success: true,
      message: 'Verificación en dos pasos completada.',
      data: {
        token,
        user: {
          ...user.toJSON(),
          roles,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCaptcha,
  register,
  login,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
  getTwoFactorStatus,
  setupTwoFactor,
  verifyTwoFactorSetup,
  disableTwoFactor,
  verifyTwoFactorLogin,
};
