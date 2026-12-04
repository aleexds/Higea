'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Higea2026!', 10);

    // 1. Crear o localizar al Dr. Roberto Méndez Alvarado (Imágenes Médicas Básicas)
    const [existingUsers] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'roberto.mendez@higea.cr' LIMIT 1"
    );

    let doctorId;
    if (existingUsers.length > 0) {
      doctorId = existingUsers[0].id;
      await queryInterface.sequelize.query(
        "UPDATE users SET specialty = 'Imágenes Médicas · Ultrasonido y Rayos X', status = 'active', updated_at = :now WHERE id = :id",
        { replacements: { now, id: doctorId } }
      );
    } else {
      await queryInterface.bulkInsert('users', [
        {
          tenant_id: 1,
          full_name: 'Dr. Roberto Méndez Alvarado',
          email: 'roberto.mendez@higea.cr',
          cedula: '1-1182-0459',
          phone: '+506 8845-3120',
          specialty: 'Imágenes Médicas · Ultrasonido y Rayos X',
          password_hash: passwordHash,
          status: 'active',
          created_at: now,
          updated_at: now,
        },
      ]);
      const [created] = await queryInterface.sequelize.query(
        "SELECT id FROM users WHERE email = 'roberto.mendez@higea.cr' LIMIT 1"
      );
      doctorId = created[0].id;
    }

    // 2. Asignar rol 'doctor' si no lo tiene
    const [doctorRole] = await queryInterface.sequelize.query(
      "SELECT id FROM roles WHERE name = 'doctor' LIMIT 1"
    );
    if (doctorRole.length > 0) {
      const roleId = doctorRole[0].id;
      const [hasRole] = await queryInterface.sequelize.query(
        'SELECT id FROM user_roles WHERE user_id = :doctorId AND role_id = :roleId LIMIT 1',
        { replacements: { doctorId, roleId } }
      );
      if (hasRole.length === 0) {
        await queryInterface.bulkInsert('user_roles', [
          { user_id: doctorId, role_id: roleId, assigned_at: now },
        ]);
      }
    }

    // 3. Vincular pacientes existentes al Dr. Roberto Méndez y acumular área 'Imágenes Médicas'
    const [patients] = await queryInterface.sequelize.query(
      'SELECT id, assigned_areas FROM patients ORDER BY id ASC LIMIT 3'
    );

    for (const p of patients) {
      const [link] = await queryInterface.sequelize.query(
        'SELECT id FROM doctor_patients WHERE doctor_id = :doctorId AND patient_id = :patientId LIMIT 1',
        { replacements: { doctorId, patientId: p.id } }
      );
      if (link.length === 0) {
        await queryInterface.bulkInsert('doctor_patients', [
          {
            doctor_id: doctorId,
            patient_id: p.id,
            is_primary: false,
            status: 'active',
            assigned_at: now,
          },
        ]);
      }

      let currentAreas = [];
      if (p.assigned_areas) {
        try {
          currentAreas = Array.isArray(p.assigned_areas) ? p.assigned_areas : JSON.parse(p.assigned_areas);
        } catch {
          currentAreas = [];
        }
      }
      if (!currentAreas.some((a) => /im[aá]genes/i.test(String(a)))) {
        const nextAreas = [...currentAreas, 'Imágenes Médicas'];
        await queryInterface.sequelize.query(
          'UPDATE patients SET assigned_areas = :areas, updated_at = :now WHERE id = :id',
          { replacements: { areas: JSON.stringify(nextAreas), now, id: p.id } }
        );
      }
    }

    // 4. Crear estudios demo de Ultrasonido (General, Obstétrico, Doppler) y Rayos X Digital si aún no existen
    if (patients.length > 0) {
      const p1 = patients[0].id;
      const p2 = patients[1]?.id || p1;
      const p3 = patients[2]?.id || p1;

      const demoStudies = [
        {
          patient_id: p1,
          modality: 'ultrasound',
          title: 'Ultrasonido Abdominal General (Hígado, Vesícula y Riñones)',
          status: 'uploaded',
          metadata: JSON.stringify({
            sub_modality: 'ultrasound_general',
            body_part: 'Abdomen Superior',
            clinical_indication: 'Control de esteatosis hepática leve y dolor en hipocondrio derecho.',
            measurements: { liver_cm: '14.6', gallbladder_wall_mm: '2.4', right_kidney_cm: '10.8', left_kidney_cm: '11.1' },
          }),
        },
        {
          patient_id: p2,
          modality: 'ultrasound',
          title: 'Ultrasonido Obstétrico + Doppler Arteria Umbilical',
          status: 'uploaded',
          metadata: JSON.stringify({
            sub_modality: 'ultrasound_obstetric',
            body_part: 'Obstétrico / Doppler Feto-Placentario',
            clinical_indication: 'Control prenatal de crecimiento fetal y flujometría Doppler.',
            measurements: { dbp_mm: '72', cc_mm: '264', ca_mm: '242', lf_mm: '53', fcf_lpm: '144', ir_umbilical: '0.62' },
          }),
        },
        {
          patient_id: p3,
          modality: 'xray',
          title: 'Rayos X Digital de Tórax (Proyección PA y Lateral)',
          status: 'uploaded',
          metadata: JSON.stringify({
            sub_modality: 'xray_digital',
            body_part: 'Tórax PA / Lateral',
            clinical_indication: 'Evaluación cardiopulmonar preoperatoria de rutina.',
            exposure: { kvp: 118, mas: 3.2, projection: 'PA + Lateral' },
          }),
        },
      ];

      for (const st of demoStudies) {
        const [exists] = await queryInterface.sequelize.query(
          'SELECT id FROM diagnostic_studies WHERE patient_id = :pid AND title = :title LIMIT 1',
          { replacements: { pid: st.patient_id, title: st.title } }
        );
        if (exists.length === 0) {
          await queryInterface.bulkInsert('diagnostic_studies', [
            {
              tenant_id: 1,
              patient_id: st.patient_id,
              modality: st.modality,
              title: st.title,
              metadata: st.metadata,
              performed_at: now,
              status: st.status,
              created_at: now,
              updated_at: now,
            },
          ]);
        }
      }

      // 5. Crear citas de Imágenes Médicas para el Dr. Roberto Méndez
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const demoAppts = [
        {
          patient_id: p1,
          reason: 'Ultrasonido Doppler Venoso de Miembros Inferiores',
          scheduled_at: tomorrow,
          status: 'confirmed',
          attendance_status: 'pending',
        },
        {
          patient_id: p2,
          reason: 'Ultrasonido Obstétrico de Control + Biometría Fetal',
          scheduled_at: yesterday,
          status: 'completed',
          attendance_status: 'present',
        },
      ];

      for (const ap of demoAppts) {
        const [exists] = await queryInterface.sequelize.query(
          'SELECT id FROM appointments WHERE doctor_id = :docId AND reason = :reason LIMIT 1',
          { replacements: { docId: doctorId, reason: ap.reason } }
        );
        if (exists.length === 0) {
          await queryInterface.bulkInsert('appointments', [
            {
              tenant_id: 1,
              patient_id: ap.patient_id,
              doctor_id: doctorId,
              medical_area: 'Imágenes Médicas',
              scheduled_at: ap.scheduled_at,
              duration_minutes: 30,
              modality: 'in_person',
              reason: ap.reason,
              status: ap.status,
              attendance_status: ap.attendance_status,
              reminder_sent: false,
              created_at: now,
              updated_at: now,
            },
          ]);
        }
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      "DELETE FROM users WHERE email = 'roberto.mendez@higea.cr'"
    );
  },
};
