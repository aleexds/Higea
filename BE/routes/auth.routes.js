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

router.post(
  '/change-password',
  authenticateJWT,
  validateBody({
    current_password: { required: true, type: 'string', minLength: 1 },
    new_password: { required: true, type: 'string', strongPassword: true },
  }),
  authController.changePassword
);

router.post('/forgot-password', authStrictLimiter, validateIdentifierMiddleware, authController.forgotPassword);

router.post(
  '/reset-password',
  authStrictLimiter,
  validateIdentifierMiddleware,
  validateBody({
    token: { required: true, type: 'string', minLength: 10 },
    new_password: { required: true, type: 'string', strongPassword: true },
  }),
  authController.resetPassword
);

module.exports = router;
