'use strict';

process.env.JWT_SECRET = process.env.JWT_SECRET || require('crypto').randomBytes(32).toString('hex');

const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../services/auth.service', () => ({
  register: jest.fn(),
  login: jest.fn(),
  requestPasswordReset: jest.fn(),
  resetPassword: jest.fn(),
}));

const authService = require('../services/auth.service');
const app = require('../app');

describe('Rutas y Controlador de Autenticación + Control de Acceso', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('GET /api/health responde 200 OK', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('Higea Clinical SaaS API');
  });

  test('POST /api/auth/register rechaza si faltan campos o consentimientos', async () => {
    const res = await request(app).post('/api/auth/register').send({
      full_name: 'Ana',
      email: 'correo-invalido',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(authService.register).not.toHaveBeenCalled();
  });

  test('POST /api/auth/register crea cuenta cuando los datos son válidos', async () => {
    authService.register.mockResolvedValue({
      token: 'fake-jwt-token',
      user: { id: 10, full_name: 'Ana Pérez', email: 'ana@higea.cr', roles: ['patient'] },
    });

    const res = await request(app).post('/api/auth/register').send({
      full_name: 'Ana Pérez',
      email: 'ana@higea.cr',
      password: 'Password2026!',
      cedula: '1-1425-0892',
      accept_privacy: true,
      accept_terms: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBe('fake-jwt-token');
  });

  test('POST /api/auth/register permite crear cuenta solo con nombre y cédula (sin correo ni teléfono)', async () => {
    authService.register.mockResolvedValue({
      token: 'fake-jwt-cedula',
      user: { id: 11, full_name: 'José Ramírez', cedula: '1-0987-0654', email: null, roles: ['patient'] },
    });

    const res = await request(app).post('/api/auth/register').send({
      full_name: 'José Ramírez',
      cedula: '109870654',
      password: 'Password2026!',
      accept_privacy: true,
      accept_terms: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.cedula).toBe('1-0987-0654');
  });

  test('POST /api/auth/login permite iniciar sesión usando solo cédula CR', async () => {
    authService.login.mockResolvedValue({
      token: 'fake-jwt-login',
      user: { id: 3, full_name: 'Carlos Morales Vega', cedula: '1-1425-0892', roles: ['patient'] },
    });

    const res = await request(app).post('/api/auth/login').send({
      identifier: '1-1425-0892',
      password: 'Higea2026!',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(authService.login).toHaveBeenCalled();
  });

  test('GET /api/admin/tenants bloquea con 403 a un paciente autenticado', async () => {
    const patientToken = jwt.sign(
      { sub: 3, email: 'carlos.morales@higea.cr', roles: ['patient'], tenant_id: 1 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app)
      .get('/api/admin/tenants')
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  test('GET /api/governance/audit/agent-runs bloquea con 403 a un médico', async () => {
    const doctorToken = jwt.sign(
      { sub: 2, email: 'elena.ramos@higea.cr', roles: ['doctor'], tenant_id: 1 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app)
      .get('/api/governance/audit/agent-runs')
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(res.status).toBe(403);
  });
});
