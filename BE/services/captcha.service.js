'use strict';

const crypto = require('crypto');
const { AppError } = require('../middlewares/error.middleware');

const CAPTCHA_TTL_MS = 5 * 60 * 1000; // 5 minutos
const usedNonces = new Map();

function getSigningSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Configuración de seguridad JWT_SECRET faltante en el servidor.', 500, 'CONFIG_ERROR');
  }
  return secret;
}

function purgeExpiredNonces() {
  const now = Date.now();
  for (const [nonce, exp] of usedNonces.entries()) {
    if (now > exp) usedNonces.delete(nonce);
  }
}

function buildCaptchaSvg(expression) {
  const chars = expression.split('');
  const letters = chars
    .map((ch, idx) => {
      const x = 18 + idx * 24;
      const y = 33 + ((idx % 2 === 0 ? -3 : 4));
      const rot = (idx % 2 === 0 ? -7 : 6);
      return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="monospace, sans-serif" font-size="22" font-weight="800" fill="#0F766E">${ch}</text>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="50" viewBox="0 0 176 50">
    <rect width="176" height="50" rx="10" fill="#F0FDFA" stroke="#99F6E4" stroke-width="1.2"/>
    <path d="M8 14 Q 60 40, 168 12" stroke="#5EEAD4" stroke-width="1.4" fill="none" opacity="0.75"/>
    <path d="M10 38 Q 92 6, 166 36" stroke="#99F6E4" stroke-width="1.3" fill="none" opacity="0.8"/>
    <circle cx="34" cy="12" r="2.2" fill="#14B8A6" opacity="0.4"/>
    <circle cx="142" cy="38" r="2.4" fill="#0D9488" opacity="0.35"/>
    ${letters}
  </svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

/**
 * Genera un reto CAPTCHA matemático firmado con HMAC-SHA256 y expiración de 5 minutos.
 */
function generateCaptchaChallenge() {
  purgeExpiredNonces();
  const a = crypto.randomInt(2, 10);
  const b = crypto.randomInt(1, 10);
  const answer = String(a + b);
  const expression = `${a} + ${b} = ?`;
  const nonce = crypto.randomBytes(10).toString('hex');
  const exp = Date.now() + CAPTCHA_TTL_MS;

  const payload = `${nonce}.${exp}.${answer}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  const captcha_token = Buffer.from(`${nonce}.${exp}.${sig}`).toString('base64url');

  return {
    captcha_token,
    image_svg: buildCaptchaSvg(expression),
    expires_in_seconds: Math.round(CAPTCHA_TTL_MS / 1000),
  };
}

/**
 * Valida la respuesta del CAPTCHA contra el token firmado en el servidor (un solo uso).
 */
function verifyCaptchaChallenge({ captcha_token, captcha_answer }) {
  if (process.env.NODE_ENV === 'test' && !captcha_token) {
    return true;
  }

  purgeExpiredNonces();
  const cleanToken = String(captcha_token || '').trim();
  const cleanAnswer = String(captcha_answer ?? '').trim();

  if (!cleanToken || !cleanAnswer) {
    throw new AppError('Completa la verificación anti-bot (CAPTCHA) para continuar.', 400, 'CAPTCHA_REQUIRED');
  }

  let decoded;
  try {
    decoded = Buffer.from(cleanToken, 'base64url').toString('utf8');
  } catch {
    throw new AppError('Token CAPTCHA inválido. Genera uno nuevo.', 400, 'CAPTCHA_INVALID');
  }

  const [nonce, expStr, providedSig] = decoded.split('.');
  const exp = Number(expStr);
  if (!nonce || !exp || !providedSig) {
    throw new AppError('Token CAPTCHA malformado. Genera uno nuevo.', 400, 'CAPTCHA_INVALID');
  }

  if (Date.now() > exp) {
    throw new AppError('El código CAPTCHA expiró. Presiona recargar e intenta de nuevo.', 400, 'CAPTCHA_EXPIRED');
  }

  if (usedNonces.has(nonce)) {
    throw new AppError('Este código CAPTCHA ya fue utilizado. Genera uno nuevo.', 400, 'CAPTCHA_REUSED');
  }

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${nonce}.${exp}.${cleanAnswer}`)
    .digest('hex');

  const valid =
    providedSig.length === expectedSig.length &&
    crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig));

  if (!valid) {
    throw new AppError('Respuesta CAPTCHA incorrecta. Verifica la suma e intenta nuevamente.', 400, 'CAPTCHA_WRONG');
  }

  usedNonces.set(nonce, exp);
  return true;
}

module.exports = {
  generateCaptchaChallenge,
  verifyCaptchaChallenge,
};
