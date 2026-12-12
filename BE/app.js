'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const apiRoutes = require('./routes');
const {
  sanitizeRequest,
  createRateLimiter,
  blockSensitivePaths,
  noStoreClinicalHeaders,
} = require('./middlewares/security.middleware');
const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(blockSensitivePaths);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);

const MOBILE_APP_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost'];
const allowedOrigins = Array.from(
  new Set([
    ...String(process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    ...MOBILE_APP_ORIGINS,
  ])
);

app.use(
  cors({
    origin(origin, callback) {
      // Permitir peticiones sin Origin (healthchecks, curl local) y orígenes explícitamente autorizados
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origen no autorizado por política CORS de Higea.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  })
);
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeRequest);

const apiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Límite de solicitudes de la API excedido. Intente nuevamente en unos minutos.',
});

app.use('/api', noStoreClinicalHeaders, apiRateLimiter, apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
