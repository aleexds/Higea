'use strict';

const express = require('express');
const router = express.Router();
const clinicalController = require('../controllers/clinical.controller');
const patientController = require('../controllers/patient.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const { validateBody, validateIdParam } = require('../middlewares/validate.middleware');

router.use(authenticateJWT, authorizeRoles('doctor', 'admin'));

router.get('/patient-alerts', patientController.getDoctorPatientAlerts);
router.get('/doctors', clinicalController.listClinicDoctors);
router.get('/patients', clinicalController.getMyPatients);
router.get('/patients/lookup', clinicalController.lookupRegisteredPatients);
router.post(
  '/patients/assign',
  validateBody({
    user_id: { required: false, type: 'number' },
    cedula: { required: false, type: 'string', maxLength: 30 },
    doctor_id: { required: false, type: 'number' },
    area: { required: true, type: 'string', minLength: 2, maxLength: 100 },
    date_of_birth: { required: false, type: 'string', date: true },
    gender: { required: false, type: 'string', enum: ['M', 'F', 'other', 'unspecified'] },
    blood_type: { required: false, type: 'string', maxLength: 10 },
    allergies: { required: false, type: 'string', maxLength: 500 },
    chronic_conditions: { required: false, type: 'string', maxLength: 1000 },
    clinical_status: { required: false, type: 'string', enum: ['stable', 'observation', 'critical'] },
    insurance_info: { required: false, type: 'string', maxLength: 150 },
    emergency_contact: { required: false, type: 'string', maxLength: 150 },
    phone: { required: false, type: 'string', maxLength: 30 },
  }),
  clinicalController.assignRegisteredPatient
);
router.get('/patients/:id', validateIdParam('id'), clinicalController.getPatientDetail);
router.get('/patients/:id/physio-record', validateIdParam('id'), clinicalController.getPatientPhysioRecord);
router.put('/patients/:id/physio-record', validateIdParam('id'), clinicalController.upsertPatientPhysioRecord);
router.get('/patients/:id/nutrition-record', validateIdParam('id'), clinicalController.getPatientNutritionRecord);
router.put('/patients/:id/nutrition-record', validateIdParam('id'), clinicalController.upsertPatientNutritionRecord);
router.get('/patients/:id/general-medicine-record', validateIdParam('id'), clinicalController.getPatientGeneralMedicineRecord);
router.put('/patients/:id/general-medicine-record', validateIdParam('id'), clinicalController.upsertPatientGeneralMedicineRecord);
router.patch(
  '/patients/:id/clinical-profile',
  validateIdParam('id'),
  validateBody({
    blood_type: { required: false, type: 'string', maxLength: 10 },
    allergies: { required: false, type: 'string', maxLength: 500 },
    chronic_conditions: { required: false, type: 'string', maxLength: 1000 },
    clinical_status: { required: false, type: 'string', enum: ['stable', 'observation', 'critical'] },
    insurance_info: { required: false, type: 'string', maxLength: 150 },
    emergency_contact: { required: false, type: 'string', maxLength: 150 },
    date_of_birth: { required: false, type: 'string', date: true },
    gender: { required: false, type: 'string', enum: ['M', 'F', 'other', 'unspecified'] },
  }),
  clinicalController.updatePatientClinicalProfile
);
router.get('/patients/:id/dental-record', validateIdParam('id'), clinicalController.getPatientDentalRecord);
router.put('/patients/:id/dental-record', validateIdParam('id'), clinicalController.upsertPatientDentalRecord);
router.get('/reports', clinicalController.listReports);

router.post(
  '/orders',
  validateBody({
    patient_id: { required: true, type: 'number' },
    order_type: { required: true, type: 'string', enum: ['radiology', 'laboratory', 'pharmacy', 'consultation'] },
    title: { required: true, type: 'string', minLength: 3, maxLength: 180 },
    priority: { required: false, type: 'string', enum: ['low', 'normal', 'high', 'urgent'] },
  }),
  clinicalController.createClinicalOrder
);

router.get('/studies', clinicalController.listDiagnosticStudies);
router.post(
  '/studies',
  validateBody({
    patient_id: { required: true, type: 'number' },
    modality: { required: true, type: 'string', enum: ['xray', 'ct', 'mri', 'ultrasound', 'lab_panel', 'other'] },
    title: { required: true, type: 'string', minLength: 3, maxLength: 180 },
  }),
  clinicalController.createDiagnosticStudy
);

router.patch(
  '/reports/:id/validate',
  validateIdParam('id'),
  validateBody({
    status: { required: true, type: 'string', enum: ['approved', 'rejected', 'pending_validation'] },
    findings: { required: false, type: 'string' },
    conclusion: { required: false, type: 'string' },
    priority: { required: false, type: 'string', enum: ['low', 'normal', 'high', 'urgent'] },
  }),
  clinicalController.validateReport
);

router.post(
  '/medications',
  validateBody({
    patient_id: { required: true, type: 'number' },
    name: { required: true, type: 'string', minLength: 2, maxLength: 150 },
    dosage: { required: true, type: 'string', minLength: 1, maxLength: 80 },
    start_date: { required: true, type: 'string', date: true },
    end_date: { required: false, type: 'string', date: true },
    schedules: { required: false, type: 'array' },
  }),
  clinicalController.prescribeMedication
);

router.get('/appointments', clinicalController.getDoctorAppointments);
router.post(
  '/appointments',
  validateBody({
    patient_id: { required: true, type: 'number' },
    doctor_id: { required: false, type: 'number' },
    scheduled_at: { required: true, type: 'string', date: true },
    modality: { required: false, type: 'string', enum: ['in_person', 'telehealth'] },
    medical_area: { required: false, type: 'string', maxLength: 100 },
    reason: { required: true, type: 'string', minLength: 3, maxLength: 255 },
    preparation_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  clinicalController.createAppointment
);
router.patch(
  '/appointments/:id/status',
  validateIdParam('id'),
  validateBody({
    status: { required: false, type: 'string', enum: ['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'] },
    attendance_status: { required: false, type: 'string', enum: ['pending', 'present', 'absent'] },
  }),
  clinicalController.updateAppointmentStatus
);
router.delete('/appointments/:id', validateIdParam('id'), clinicalController.deleteAppointment);

router.get('/documents', clinicalController.listClinicalDocuments);
router.post(
  '/documents',
  validateBody({
    title: { required: true, type: 'string', minLength: 3, maxLength: 200 },
    category: {
      required: false,
      type: 'string',
      enum: ['radiology', 'pharmacology', 'laboratory', 'triage', 'governance', 'general'],
    },
    content: { required: true, type: 'string', minLength: 20 },
  }),
  clinicalController.createClinicalDocument
);

module.exports = router;
