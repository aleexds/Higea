'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { AppError } = require('../middlewares/error.middleware');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function getMasterSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET no configurado en el servidor.', 500, 'CONFIG_ERROR');
  }
  return secret;
}

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Genera un secreto Base32 de 160 bits (estándar Google Authenticator).
 */
function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

/**
 * Construye la URI otpauth:// estándar para escanear con Google Authenticator, Authy o Microsoft Authenticator.
 */
function buildOtpAuthUri({ secret, accountLabel, issuer = 'Higea Clinical' }) {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${iss}&algorithm=SHA1&digits=6&period=30`;
}

/**
 * Calcula un código TOTP de 6 dígitos (RFC 6238, SHA-1, ventana de 30s).
 */
function generateTotpToken(secret, counterOffset = 0, nowMs = Date.now()) {
  const key = base32Decode(secret);
  const counter = Math.floor(nowMs / 1000 / 30) + counterOffset;
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1000000).padStart(6, '0');
}

/**
 * Verifica un código de 6 dígitos de Google Authenticator permitiendo +-1 ventana (30s) por desfase de reloj.
 */
function verifyTotpCode(secret, inputCode, windowSteps = 1) {
  const cleanCode = String(inputCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const providedBuf = Buffer.from(cleanCode, 'utf8');
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const expected = generateTotpToken(secret, offset);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

/**
 * Cifra el secreto TOTP en reposo con AES-256-GCM usando clave derivada de JWT_SECRET.
 */
function encryptTotpSecret(plainSecret) {
  const key = crypto.createHash('sha256').update(`totp-enc:${getMasterSecret()}`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

function decryptTotpSecret(stored) {
  const [ivHex, tagHex, dataHex] = String(stored || '').split('.');
  if (!ivHex || !tagHex || !dataHex) {
    throw new AppError('Secreto 2FA almacenado inválido.', 500, 'TOTP_DECRYPT_ERROR');
  }
  const key = crypto.createHash('sha256').update(`totp-enc:${getMasterSecret()}`).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Emite un token temporal (5 minutos) que SOLO permite completar el paso 2 de Google Authenticator.
 */
function signPending2faToken(userId) {
  return jwt.sign(
    { sub: userId, purpose: '2fa_pending' },
    getMasterSecret(),
    { expiresIn: '5m' }
  );
}

function verifyPending2faToken(token) {
  try {
    const decoded = jwt.verify(String(token || ''), getMasterSecret());
    if (decoded?.purpose !== '2fa_pending' || !decoded?.sub) {
      throw new Error('invalid purpose');
    }
    return decoded.sub;
  } catch {
    throw new AppError('La verificación 2FA expiró. Inicia sesión nuevamente.', 401, 'PENDING_2FA_EXPIRED');
  }
}

module.exports = {
  generateTotpSecret,
  buildOtpAuthUri,
  generateTotpToken,
  verifyTotpCode,
  encryptTotpSecret,
  decryptTotpSecret,
  signPending2faToken,
  verifyPending2faToken,
};
