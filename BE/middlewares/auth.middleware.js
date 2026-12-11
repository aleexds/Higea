'use strict';

const jwt = require('jsonwebtoken');
const db = require('../models');

// Lista de revocación en memoria (jti -> expMs) para invalidar tokens al cerrar sesión
const revokedTokens = new Map();
const userMetaCache = new Map(); // userId -> { specialty, status, ts }
const USER_META_TTL_MS = 30 * 1000;

async function resolveUserMeta(userId, decodedSpecialty) {
  if (!userId) return { specialty: decodedSpecialty || '', status: 'active' };
  const cached = userMetaCache.get(userId);
  if (cached && Date.now() - cached.ts < USER_META_TTL_MS) {
    return { specialty: decodedSpecialty || cached.specialty, status: cached.status };
  }
  try {
    const u = await db.User.findByPk(userId, { attributes: ['specialty', 'status'] });
    const meta = {
      specialty: u?.specialty || decodedSpecialty || '',
      status: u?.status || 'inactive',
      ts: Date.now(),
    };
    userMetaCache.set(userId, meta);
    return meta;
  } catch {
    return { specialty: decodedSpecialty || '', status: 'active' };
  }
}

function revokeToken(jti, expSeconds) {
  if (!jti) return;
  const expiresAt = expSeconds ? expSeconds * 1000 : Date.now() + 8 * 60 * 60 * 1000;
  revokedTokens.set(jti, expiresAt);
}

function isTokenRevoked(jti) {
  if (!jti) return false;
  const expiresAt = revokedTokens.get(jti);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    revokedTokens.delete(jti);
    return false;
  }
  return true;
}

function clearRevokedTokens() {
  revokedTokens.clear();
}

function extractCookieToken(req) {
  const raw = req.headers?.cookie;
  if (!raw || typeof raw !== 'string') return null;
  const pairs = raw.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'higea_session') {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

async function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = extractCookieToken(req);
  const token = bearerToken || cookieToken;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Autenticación requerida. Inicia sesión para acceder a este recurso.',
    });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({
      success: false,
      message: 'Configuración de seguridad JWT incompleta en el servidor.',
    });
  }

  try {
    const decoded = jwt.verify(token, secret);
    if (decoded.jti && isTokenRevoked(decoded.jti)) {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_REVOKED',
        message: 'La sesión fue cerrada. Inicie sesión nuevamente.',
      });
    }

    const { specialty, status } = await resolveUserMeta(decoded.sub, decoded.specialty);
    if (status !== 'active') {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_INACTIVE',
        message: 'Esta cuenta se encuentra desactivada o restringida. Contacte a Gerencia.',
      });
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email,
      roles: Array.isArray(decoded.roles) ? decoded.roles : [],
      specialty,
      tenant_id: decoded.tenant_id ?? null,
      jti: decoded.jti || null,
      exp: decoded.exp || null,
    };
    return next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      success: false,
      message: isExpired
        ? 'La sesión ha expirado. Inicie sesión nuevamente.'
        : 'Token de autenticación inválido.',
      code: isExpired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
    });
  }
}

module.exports = {
  authenticateJWT,
  revokeToken,
  isTokenRevoked,
  clearRevokedTokens,
};
