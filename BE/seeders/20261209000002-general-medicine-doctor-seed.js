'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Higea2026!', 10);

    // 0. Crear tabla general_medicine_records si no existe
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS general_medicine_records (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        patient_id INT UNSIGNED NOT NULL UNIQUE,
        tenant_id INT UNSIGNED NOT NULL DEFAULT 1,
        doctor_id INT UNSIGNED NULL,
        systolic_bp INT NULL DEFAULT 120,
        diastolic_bp INT NULL DEFAULT 78,
        heart_rate_bpm INT NULL DEFAULT 72,
        respiratory_rate INT NULL DEFAULT 16,
        temperature_c DECIMAL(4,1) NULL DEFAULT 36.6,
        spo2_pct INT NULL DEFAULT 98,
        blood_glucose_mg_dl INT NULL DEFAULT 96,
        weight_kg DECIMAL(5,2) NULL DEFAULT 72.00,
        height_cm DECIMAL(5,1) NULL DEFAULT 170.0,
        chief_complaint VARCHAR(300) NULL,
        primary_diagnosis VARCHAR(280) NULL,
        cie10_code VARCHAR(24) NULL,
        cardiovascular_risk_pct DECIMAL(4,1) NULL DEFAULT 4.5,
        clinical_alerts TEXT NULL,
        ai_clinical_summary TEXT NULL,
        system_findings_json JSON NULL,
        prescriptions_json JSON NULL,
        lab_orders_json JSON NULL,
        vitals_history_json JSON NULL,
        soap_consultations_json JSON NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_genmed_doctor (doctor_id),
        CONSTRAINT fk_genmed_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 1. Crear o actualizar a la Médica General: Dra. Valeria Méndez Rojas
    const [existingUsers] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'valeria.mendez@higea.cr' LIMIT 1"
    );

    let doctorId;
    if (existingUsers.length > 0) {
      doctorId = existingUsers[0].id;
      await queryInterface.sequelize.query(
        "UPDATE users SET specialty = 'Medicina General y Atención Primaria', status = 'active', updated_at = :now WHERE id = :id",
        { replacements: { now, id: doctorId } }
      );
    } else {
      await queryInterface.bulkInsert('users', [
        {
          tenant_id: 1,
          full_name: 'Dra. Valeria Méndez Rojas',
          email: 'valeria.mendez@higea.cr',
          cedula: '1-1420-0814',
          phone: '+506 8742-6105',
          specialty: 'Medicina General y Atención Primaria',
          password_hash: passwordHash,
          status: 'active',
          created_at: now,
          updated_at: now,
        },
      ]);
      const [inserted] = await queryInterface.sequelize.query(
        "SELECT id FROM users WHERE email = 'valeria.mendez@higea.cr' LIMIT 1"
      );
      doctorId = inserted[0].id;
    }

    // 2. Asignar rol doctor en user_roles
    const [docRoles] = await queryInterface.sequelize.query("SELECT id FROM roles WHERE name = 'doctor' LIMIT 1");
    if (docRoles.length > 0) {
      const roleId = docRoles[0].id;
      const [hasRole] = await queryInterface.sequelize.query(
        'SELECT 1 FROM user_roles WHERE user_id = :uid AND role_id = :rid LIMIT 1',
        { replacements: { uid: doctorId, rid: roleId } }
      );
      if (hasRole.length === 0) {
        await queryInterface.bulkInsert('user_roles', [{ user_id: doctorId, role_id: roleId }]);
      }
    }

    // 3. Vincular pacientes #1 (Carlos) y #2 (Sofía) y sembrar registros clínicos de Medicina General
    const [patients] = await queryInterface.sequelize.query('SELECT id, assigned_areas FROM patients WHERE id IN (1, 2)');
    for (const p of patients) {
      const [link] = await queryInterface.sequelize.query(
        'SELECT id FROM doctor_patients WHERE doctor_id = :did AND patient_id = :pid LIMIT 1',
        { replacements: { did: doctorId, pid: p.id } }
      );
      if (link.length === 0) {
        await queryInterface.bulkInsert('doctor_patients', [
          { doctor_id: doctorId, patient_id: p.id, is_primary: false, status: 'active', assigned_at: now },
        ]);
      }

      let areas = [];
      try {
        areas = Array.isArray(p.assigned_areas) ? p.assigned_areas : JSON.parse(p.assigned_areas || '[]');
      } catch {
        areas = [];
      }
      if (!areas.some((a) => /medicina general/i.test(String(a)))) {
        areas.push('Medicina General');
        await queryInterface.sequelize.query(
          'UPDATE patients SET assigned_areas = :areas, updated_at = :now WHERE id = :id',
          { replacements: { areas: JSON.stringify(areas), now, id: p.id } }
        );
      }
    }

    // 4. Expediente de Medicina General para Carlos (#1)
    const carlosData = {
      patient_id: 1,
      tenant_id: 1,
      doctor_id: doctorId,
      systolic_bp: 138,
      diastolic_bp: 86,
      heart_rate_bpm: 78,
      respiratory_rate: 16,
      temperature_c: 36.6,
      spo2_pct: 98,
      blood_glucose_mg_dl: 128,
      weight_kg: 84.2,
      height_cm: 174.0,
      chief_complaint: 'Control trimestral de presión arterial, glucemia capilar y renovación de receta crónica',
      primary_diagnosis: 'Hipertensión esencial controlada parcialmente y diabetes mellitus tipo 2 en seguimiento',
      cie10_code: 'I10 / E11.9',
      cardiovascular_risk_pct: 11.4,
      clinical_alerts: 'Alergia registrada a Penicilina. Vigilar cifras tensionales vespertinas y control de HbA1c.',
      ai_clinical_summary: 'Paciente masculino con control cardiometabólico en evolución favorable, presión arterial limítrofe alta (138/86 mmHg) y glucemia basal en vigilancia.',
      system_findings_json: JSON.stringify({
        cardiovascular: { status: 'watch', note: 'Ruidos cardíacos rítmicos sin soplos; PA limítrofe alta 138/86 mmHg, continuar monitoreo domiciliario.' },
        respiratory: { status: 'normal', note: 'Murmullo vesicular conservado bilateralmente sin sibilancias ni crepitantes. SpO2 98%.' },
        neurological: { status: 'normal', note: 'Consciente, orientado en tres esferas, pares craneales íntegros, sin focalización.' },
        gastrointestinal: { status: 'normal', note: 'Abdomen blando, depresible, no doloroso a la palpación, ruidos hidroaéreos presentes.' },
        renal_metabolic: { status: 'watch', note: 'Glucemia capilar 128 mg/dL en control por DM2; pendiente microalbuminuria anual.' },
        musculoskeletal: { status: 'normal', note: 'Extremidades simétricas sin edemas maleolares, pulsos pedios presentes.' },
      }),
      prescriptions_json: JSON.stringify([
        {
          id: 'rx-carlos-1',
          date: '2026-12-09',
          medication: 'Losartán Potásico',
          dosage: '50 mg',
          frequency: 'Cada 24 horas (mañana)',
          duration: '90 días',
          route: 'Oral',
          instructions: 'Tomar a la misma hora cada mañana y registrar presión arterial 3 veces por semana.',
          safety_status: 'safe',
        },
        {
          id: 'rx-carlos-2',
          date: '2026-12-09',
          medication: 'Metformina Liberación Prolongada',
          dosage: '850 mg',
          frequency: 'Cada 12 horas con alimentos',
          duration: '90 días',
          route: 'Oral',
          instructions: 'Ingerir junto con desayuno y cena para minimizar molestias gástricas.',
          safety_status: 'safe',
        },
      ]),
      lab_orders_json: JSON.stringify([
        { id: 'lab-c-1', test: 'Hemoglobina Glicosilada (HbA1c)', category: 'Metabólico', priority: 'normal', status: 'pendiente', date: '2026-12-09' },
        { id: 'lab-c-2', test: 'Perfil Lipídico Completo (CT, LDL, HDL, TG)', category: 'Cardiovascular', priority: 'normal', status: 'pendiente', date: '2026-12-09' },
        { id: 'lab-c-3', test: 'Creatinina Sérica y Relación Albúmina/Creatinina', category: 'Renal', priority: 'normal', status: 'completado', date: '2026-10-15', result: 'TFG 89 mL/min (Normal)' },
      ]),
      vitals_history_json: JSON.stringify([
        { date: '2026-09-12', systolic_bp: 146, diastolic_bp: 92, heart_rate_bpm: 82, blood_glucose_mg_dl: 144, spo2_pct: 97 },
        { date: '2026-10-20', systolic_bp: 142, diastolic_bp: 88, heart_rate_bpm: 80, blood_glucose_mg_dl: 136, spo2_pct: 98 },
        { date: '2026-12-09', systolic_bp: 138, diastolic_bp: 86, heart_rate_bpm: 78, blood_glucose_mg_dl: 128, spo2_pct: 98 },
      ]),
      soap_consultations_json: JSON.stringify([
        {
          id: 'soap-gm-c1',
          date: '2026-12-09',
          cie10_code: 'I10 / E11.9',
          subjective: 'Paciente acude a control general de rutina. Refiere buena tolerancia a medicación, sin disnea, dolor torácico ni mareos.',
          objective: 'PA 138/86 mmHg, FC 78 lpm, FR 16 rpm, Temp 36.6 °C, SpO2 98%, Glucemia 128 mg/dL. Auscultación cardiopulmonar normal, sin edemas.',
          assessment: 'Hipertensión esencial y diabetes tipo 2 con tendencia descendente favorable en cifras tensionales y glucémicas.',
          plan: 'Mantener esquema con Losartán 50 mg y Metformina XR 850 mg, solicitar HbA1c y perfil lipídico de control, cita en 8 semanas.',
        },
      ]),
    };

    // 5. Expediente de Medicina General para Sofía (#2)
    const sofiaData = {
      patient_id: 2,
      tenant_id: 1,
      doctor_id: doctorId,
      systolic_bp: 114,
      diastolic_bp: 72,
      heart_rate_bpm: 68,
      respiratory_rate: 15,
      temperature_c: 36.5,
      spo2_pct: 99,
      blood_glucose_mg_dl: 88,
      weight_kg: 61.5,
      height_cm: 164.0,
      chief_complaint: 'Seguimiento de cefalea migrañosa episódica y chequeo médico preventivo anual',
      primary_diagnosis: 'Migraña sin aura en seguimiento ambulatorio',
      cie10_code: 'G43.0',
      cardiovascular_risk_pct: 1.8,
      clinical_alerts: 'Vigilar frecuencia mensual de episodios de migraña e higiene de sueño.',
      ai_clinical_summary: 'Paciente femenina hemodinámicamente estable con signos vitales óptimos; seguimiento preventivo y control de episodios de migraña sin aura.',
      system_findings_json: JSON.stringify({
        cardiovascular: { status: 'normal', note: 'PA 114/72 mmHg, FC 68 lpm regular, sin soplos.' },
        respiratory: { status: 'normal', note: 'Campos pulmonares limpios, buena expansión torácica, SpO2 99%.' },
        neurological: { status: 'watch', note: 'Refiere 2 episodios de cefalea hemicraneal pulsátil en el último mes; exploración neurológica normal sin déficit.' },
        gastrointestinal: { status: 'normal', note: 'Abdomen normal, sin dolor epigástrico.' },
        renal_metabolic: { status: 'normal', note: 'Glucemia basal 88 mg/dL, perfil metabólico dentro de parámetros ideales.' },
        musculoskeletal: { status: 'normal', note: 'Leve tensión trapecial asociada a jornada laboral, fuerza conservada.' },
      }),
      prescriptions_json: JSON.stringify([
        {
          id: 'rx-sofia-1',
          date: '2026-12-09',
          medication: 'Sumatriptán',
          dosage: '50 mg',
          frequency: 'Dosis única al inicio de crisis (máx. 100 mg/día)',
          duration: 'Según necesidad (PRN)',
          route: 'Oral',
          instructions: 'Tomar al inicio de la cefalea migrañosa; no exceder 2 días por semana.',
          safety_status: 'safe',
        },
      ]),
      lab_orders_json: JSON.stringify([
        { id: 'lab-s-1', test: 'Hemograma Completo + Ferritina', category: 'Hematología', priority: 'normal', status: 'pendiente', date: '2026-12-09' },
        { id: 'lab-s-2', test: 'TSH y T4 Libre', category: 'Endocrinología', priority: 'normal', status: 'completado', date: '2026-10-08', result: 'TSH 2.1 uUI/mL (Normal)' },
      ]),
      vitals_history_json: JSON.stringify([
        { date: '2026-09-18', systolic_bp: 118, diastolic_bp: 74, heart_rate_bpm: 72, blood_glucose_mg_dl: 91, spo2_pct: 99 },
        { date: '2026-12-09', systolic_bp: 114, diastolic_bp: 72, heart_rate_bpm: 68, blood_glucose_mg_dl: 88, spo2_pct: 99 },
      ]),
      soap_consultations_json: JSON.stringify([
        {
          id: 'soap-gm-s1',
          date: '2026-12-09',
          cie10_code: 'G43.0',
          subjective: 'Acude a chequeo general. Reporta 2 episodios de migraña moderada en el mes asociados a estrés laboral, sin aura visual ni vómitos.',
          objective: 'PA 114/72 mmHg, FC 68 lpm, Temp 36.5 °C, SpO2 99%. Examen neurológico y cardiopulmonar completamente normal.',
          assessment: 'Migraña sin aura bien controlada, sin signos de alarma neurológica.',
          plan: 'Mantener Sumatriptán 50 mg PRN, diario de desencadenantes, hemograma y ferritina de control preventivo.',
        },
      ]),
    };

    for (const row of [carlosData, sofiaData]) {
      const [exists] = await queryInterface.sequelize.query(
        'SELECT id FROM general_medicine_records WHERE patient_id = :pid LIMIT 1',
        { replacements: { pid: row.patient_id } }
      );
      if (exists.length === 0) {
        await queryInterface.bulkInsert('general_medicine_records', [{ ...row, created_at: now, updated_at: now }]);
      }
    }

    // 6. Citas de agenda para Medicina General
    const [existingAppts] = await queryInterface.sequelize.query(
      'SELECT id FROM appointments WHERE doctor_id = :did LIMIT 1',
      { replacements: { did: doctorId } }
    );
    if (existingAppts.length === 0) {
      const appt1 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 30, 0);
      const appt2 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 0, 0);
      await queryInterface.bulkInsert('appointments', [
        {
          tenant_id: 1,
          patient_id: 1,
          doctor_id: doctorId,
          scheduled_at: appt1,
          modality: 'in_person',
          medical_area: 'Medicina General',
          reason: 'Control cardiometabólico y revisión de signos vitales',
          status: 'confirmed',
          attendance_status: 'pending',
          created_at: now,
          updated_at: now,
        },
        {
          tenant_id: 1,
          patient_id: 2,
          doctor_id: doctorId,
          scheduled_at: appt2,
          modality: 'telehealth',
          medical_area: 'Medicina General',
          reason: 'Seguimiento de migraña episódica y resultados preventivos',
          status: 'scheduled',
          attendance_status: 'pending',
          created_at: now,
          updated_at: now,
        },
      ]);
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS general_medicine_records;');
  },
};
