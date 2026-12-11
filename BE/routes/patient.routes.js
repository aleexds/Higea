'use strict';

const express = require('express');
const router = express.Router();
const patientController = require('../controllers/patient.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const { validateBody, validateIdParam } = require('../middlewares/validate.middleware');

router.use(authenticateJWT, authorizeRoles('patient'));

router.get('/overview', patientController.getPatientOverview);
router.get('/reports', patientController.getApprovedReports);
router.get('/medications', patientController.getMyMedications);
router.get('/doctors', patientController.getAvailableDoctors);
router.get('/appointments', patientController.getMyAppointments);
router.get('/emergency-card', patientController.getEmergencyCard);
router.get('/legal-consents', patientController.getPatientLegalConsents);
router.post(
  '/legal-consents',
  validateBody({
    consent_key: {
      required: true,
      type: 'string',
      enum: ['emergency_ice_card', 'clinical_interoperability', 'ai_clinical_support', 'medical_notifications'],
    },
    accepted: { required: true, type: 'boolean' },
  }),
  patientController.upsertPatientLegalConsent
);
router.get('/checkins', patientController.getMyCheckins);
router.post('/checkins', patientController.upsertTodayCheckin);

router.post(
  '/appointments',
  validateBody({
    doctor_id: { required: true, type: 'number' },
    scheduled_at: { required: true, type: 'string', date: true },
    modality: { required: false, type: 'string', enum: ['in_person', 'telehealth'] },
    reason: { required: true, type: 'string', minLength: 3, maxLength: 255 },
  }),
  patientController.requestAppointment
);

router.patch(
  '/appointments/:id',
  validateIdParam('id'),
  validateBody({
    scheduled_at: { required: false, type: 'string', date: true },
    modality: { required: false, type: 'string', enum: ['in_person', 'telehealth'] },
    status: { required: false, type: 'string', enum: ['cancelled'] },
  }),
  patientController.updateOwnAppointment
);

module.exports = router;
