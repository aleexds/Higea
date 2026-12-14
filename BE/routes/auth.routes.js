'use strict';

const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');
const { validateBody, isValidEmail, isValidCedulaCR } = require('../middlewares/validate.middleware');
const { createRateLimiter } = require('../middlewares/security.middleware');

const authStrictLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Demasiados intentos de autenticación. Espere 15 minutos antes de reintentar.',
});

function validateIdentifierMiddleware(req, res, next) {
  const raw = (req.body?.identifier || req.body?.email || '').toString().trim();
  if (!raw) {
    return res.status(400).json({
      success: false,
      message: 'Error de validación en los datos enviados.',
      errors: [{ field: 'identifier', message: 'Ingresa tu cédula o correo electrónico.' }],
    });
  }
  if (!isValidEmail(raw) && !isValidCedulaCR(raw)) {
    return res.status(400).json({
      success: false,
      message: 'Error de validación en los datos enviados.',
      errors: [
        {
          field: 'identifier',
          message: 'Ingresa una cédula de Costa Rica válida (ej. 1-1425-0892) o un correo electrónico válido.',
        },
      ],
    });
  }
  return next();
}

router.get('/captcha', authController.getCaptcha);

router.post(
  '/register',
  authStrictLimiter,
  validateBody({
    full_name: { required: true, type: 'string', minLength: 3, maxLength: 150 },
    cedula: { required: true, type: 'string', cedula: true },
    email: { required: false, type: 'string', email: true, maxLength: 150 },
    phone: { required: false, type: 'string', minLength: 8, maxLength: 30 },
    password: { required: true, type: 'string', strongPassword: true },
    accept_privacy: { required: true, type: 'boolean' },
    accept_terms: { required: true, type: 'boolean' },
  }),
  authController.register
);

router.post(
  '/login',
  authStrictLimiter,
  validateIdentifierMiddleware,
  validateBody({
    password: { required: true, type: 'string', minLength: 1 },
  }),
  authController.login
);

router.post('/logout', authenticateJWT, authController.logout);
router.get('/me', authenticateJWT, authController.me);

// Autenticación en dos pasos (2FA · Google Authenticator TOTP RFC 6238)
router.get('/2fa/status', authenticateJWT, authController.getTwoFactorStatus);
router.post('/2fa/setup', authenticateJWT, authController.setupTwoFactor);
router.post(
  '/2fa/verify-setup',
  authenticateJWT,
  validateBody({ code: { required: true, type: 'string', minLength: 6, maxLength: 8 } }),
  authController.verifyTwoFactorSetup
);
router.post(
  '/2fa/disable',
  authenticateJWT,
  validateBody({ code: { required: true, type: 'string', minLength: 6, maxLength: 8 } }),
  authController.disableTwoFactor
);
router.post(
  '/2fa/verify-login',
  authStrictLimiter,
  validateBody({
    pending_2fa_token: { required: true, type: 'string', minLength: 20 },
    code: { required: true, type: 'string', minLength: 6, maxLength: 8 },
  }),
  authController.verifyTwoFactorLogin
);

router.post(
  '/change-password',
  authenticateJWT,
  validateBody({
    current_password: { required: true, type: 'string', minLength: 1 },
    new_password: { required: true, type: 'string', strongPassword: true },
  }),
  authController.changePassword
);

router.post(
  '/forgot-password',
  authStrictLimiter,
  validateBody({
    cedula: { required: true, type: 'string', cedula: true },
    email: { required: false, type: 'string', email: true, maxLength: 150 },
  }),
  authController.forgotPassword
);

router.post(
  '/reset-password',
  authStrictLimiter,
  validateBody({
    token: { required: true, type: 'string', minLength: 16 },
    email: { required: false, type: 'string', email: true, maxLength: 150 },
    new_password: { required: true, type: 'string', strongPassword: true },
  }),
  authController.resetPassword
);

module.exports = router;
