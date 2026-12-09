'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Higea2026!', 10);

    // 0. Crear tabla physio_records si no existe
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS physio_records (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        patient_id INT UNSIGNED NOT NULL UNIQUE,
        tenant_id INT UNSIGNED NULL,
        doctor_id INT UNSIGNED NULL,
        primary_diagnosis VARCHAR(255) NULL,
        affected_side VARCHAR(40) NOT NULL DEFAULT 'Derecho',
        sessions_completed INT NOT NULL DEFAULT 0,
        sessions_planned INT NOT NULL DEFAULT 12,
        eva_rest INT NOT NULL DEFAULT 0,
        eva_load INT NOT NULL DEFAULT 0,
        functional_scale_name VARCHAR(60) NULL DEFAULT 'WOMAC',
        functional_score INT NULL DEFAULT 0,
        precautions TEXT NULL,
        ai_rehab_summary TEXT NULL,
        pain_zones_json JSON NULL,
        rom_records_json JSON NULL,
        exercise_plan_json JSON NULL,
        soap_notes_json JSON NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_physio_doctor (doctor_id),
        CONSTRAINT fk_physio_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 1. Crear o localizar a Licda. Camila Vargas Solano (Fisioterapia y Rehabilitación Funcional)
    const [existingUsers] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'camila.vargas@higea.cr' LIMIT 1"
    );

    let doctorId;
    if (existingUsers.length > 0) {
      doctorId = existingUsers[0].id;
      await queryInterface.sequelize.query(
        "UPDATE users SET specialty = 'Fisioterapia y Rehabilitación Funcional', status = 'active', updated_at = :now WHERE id = :id",
        { replacements: { now, id: doctorId } }
      );
    } else {
      await queryInterface.bulkInsert('users', [
        {
          tenant_id: 1,
          full_name: 'Licda. Camila Vargas Solano',
          email: 'camila.vargas@higea.cr',
          cedula: '1-1592-0418',
          phone: '+506 8712-4930',
          specialty: 'Fisioterapia y Rehabilitación Funcional',
          password_hash: passwordHash,
          status: 'active',
          created_at: now,
          updated_at: now,
        },
      ]);
      const [created] = await queryInterface.sequelize.query(
        "SELECT id FROM users WHERE email = 'camila.vargas@higea.cr' LIMIT 1"
      );
      doctorId = created[0].id;
    }

    // 2. Asignar rol 'doctor'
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

    // 3. Vincular pacientes existentes (Carlos y Sofía) y añadir área 'Fisioterapia y Rehabilitación Funcional'
    const [patients] = await queryInterface.sequelize.query(
      'SELECT id, assigned_areas FROM patients ORDER BY id ASC LIMIT 2'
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
      if (!currentAreas.some((a) => /fisioterap/i.test(String(a)))) {
        const nextAreas = [...currentAreas, 'Fisioterapia y Rehabilitación Funcional'];
        await queryInterface.sequelize.query(
          'UPDATE patients SET assigned_areas = :areas, updated_at = :now WHERE id = :id',
          { replacements: { areas: JSON.stringify(nextAreas), now, id: p.id } }
        );
      }
    }

    // 4. Sembrar expedientes de Fisioterapia realistas (Carlos y Sofía)
    const p1 = patients[0]?.id;
    const p2 = patients[1]?.id;

    if (p1) {
      const [ex1] = await queryInterface.sequelize.query(
        'SELECT id FROM physio_records WHERE patient_id = :pid LIMIT 1',
        { replacements: { pid: p1 } }
      );
      if (ex1.length === 0) {
        await queryInterface.bulkInsert('physio_records', [
          {
            patient_id: p1,
            tenant_id: 1,
            doctor_id: doctorId,
            primary_diagnosis: 'Rehabilitación post-inmovilización de antebrazo derecho y rigidez articular de codo/muñeca',
            affected_side: 'Derecho',
            sessions_completed: 5,
            sessions_planned: 12,
            eva_rest: 2,
            eva_load: 5,
            functional_scale_name: 'DASH',
            functional_score: 38,
            precautions: 'Evitar cargas axiales máximas y torsiones bruscas en pronosupinación hasta completar consolidación cortical. Vigilar hipoglucemia durante ejercicio terapéutico (diabetes tipo 2).',
            ai_rehab_summary:
              'RESUMEN DE EVOLUCIÓN FUNCIONAL:\nPaciente en fase subaguda de rehabilitación de miembro superior derecho tras inmovilización por fractura diafisaria de radio y cúbito. Muestra ganancia progresiva de 22 grados en flexión de codo y reducción de 2 puntos en dolor EVA bajo carga. Se recomienda continuar terapia manual suave, movilización activa asistida de pronosupinación y fortalecimiento isométrico progresivo.',
            pain_zones_json: JSON.stringify([
              { zone_id: 'right_elbow', label: 'Codo y Antebrazo Derecho', eva: 5, quality: 'Rigidez / Tirantez', context: 'Con movimiento', notes: 'Tope elástico al final de la supinación.' },
              { zone_id: 'right_wrist', label: 'Muñeca Derecha', eva: 4, quality: 'Sordo', context: 'Bajo carga', notes: 'Molestia leve al apoyar peso o girar perillas.' },
              { zone_id: 'right_shoulder', label: 'Hombro Derecho', eva: 2, quality: 'Tensión muscular', context: 'En reposo', notes: 'Sobrecarga compensatoria de trapecio superior por uso de cabestrillo.' },
            ]),
            rom_records_json: JSON.stringify([
              { id: 'rom-c1', date: '2026-11-18', joint: 'elbow', side: 'Derecho', arom_deg: 92, prom_deg: 102, target_deg: 140, end_feel: 'Firme', mmt_grade: 3, pain_during_rom: true },
              { id: 'rom-c2', date: '2026-11-26', joint: 'elbow', side: 'Derecho', arom_deg: 105, prom_deg: 114, target_deg: 140, end_feel: 'Firme', mmt_grade: 4, pain_during_rom: true },
              { id: 'rom-c3', date: '2026-12-05', joint: 'elbow', side: 'Derecho', arom_deg: 118, prom_deg: 126, target_deg: 140, end_feel: 'Firme', mmt_grade: 4, pain_during_rom: false },
            ]),
            exercise_plan_json: JSON.stringify([
              { id: 'ex-c1', exercise_key: 'forearm_pronosupination', name: 'Pronosupinación Activa de Antebrazo', target_joint: 'Codo / Antebrazo', sets: 3, reps: 12, hold_sec: 3, frequency: '2 veces al día', load: 'Sin peso / bastón ligero', phase: 'Fase 2 · Movilidad Activa', notes: 'Mantener el codo pegado al costado a 90 grados.' },
              { id: 'ex-c2', exercise_key: 'shoulder_abduction', name: 'Elevación y Abducción Escapular de Hombro', target_joint: 'Hombro', sets: 3, reps: 10, hold_sec: 2, frequency: 'Diario', load: 'Peso corporal', phase: 'Fase 2 · Descarga Compensatoria', notes: 'Evitar encoger el trapecio superior.' },
            ]),
            soap_notes_json: JSON.stringify([
              {
                id: 'soap-c1',
                date: '2026-12-05',
                session_number: 5,
                subjective: 'Paciente refiere menor rigidez matutina en antebrazo derecho y mayor facilidad para vestirse. Cumplió el programa domiciliario 5 de 7 días.',
                objective: 'Codo derecho AROM flexión 118 grados (ganancia de 13 grados respecto a sesión previa), PROM 126 grados, end-feel firme, fuerza Daniels 4/5. EVA reposo 2/10, EVA carga 5/10. Aplicado calor húmedo 12 min, terapia manual miofascial y movilización articular grado II.',
                assessment: 'Evolución favorable en rango de movimiento y control del dolor. Persiste leve déficit de supinación terminal que requiere trabajo activo progresivo.',
                plan: 'Progresar ejercicios de pronosupinación con resistencia elástica suave (banda amarilla), mantener control escapular y reevaluar escala DASH en sesión 8.',
                modalities: ['Termoterapia', 'Terapia Manual', 'Cinesiterapia Activa'],
                hep_adherence_pct: 82,
              },
            ]),
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }

    if (p2) {
      const [ex2] = await queryInterface.sequelize.query(
        'SELECT id FROM physio_records WHERE patient_id = :pid LIMIT 1',
        { replacements: { pid: p2 } }
      );
      if (ex2.length === 0) {
        await queryInterface.bulkInsert('physio_records', [
          {
            patient_id: p2,
            tenant_id: 1,
            doctor_id: doctorId,
            primary_diagnosis: 'Rehabilitación de marcha y fortalecimiento post-fractura diafisaria de tibia derecha',
            affected_side: 'Derecho',
            sessions_completed: 7,
            sessions_planned: 14,
            eva_rest: 1,
            eva_load: 3,
            functional_scale_name: 'WOMAC',
            functional_score: 24,
            precautions: 'Progresar carga parcial a total según tolerancia al dolor (< 3/10). Evitar saltos o impacto hasta completar semana 16 de consolidación ósea.',
            ai_rehab_summary:
              'RESUMEN DE EVOLUCIÓN FUNCIONAL:\nPaciente con excelente progresión funcional en miembro inferior derecho. Flexión de rodilla en 128 grados (muy cerca del objetivo de 135 grados) y dorsiflexión de tobillo recuperada en un 85 por ciento. Dolor bajo carga controlado en 3/10. Lista para transición a fortalecimiento excéntrico controlado y propiocepción monopodal.',
            pain_zones_json: JSON.stringify([
              { zone_id: 'right_knee', label: 'Rodilla Derecha', eva: 3, quality: 'Sordo', context: 'Bajo carga', notes: 'Leve molestia al bajar gradas.' },
              { zone_id: 'right_ankle', label: 'Tobillo Derecho', eva: 3, quality: 'Rigidez', context: 'Con movimiento', notes: 'Limitación leve en dorsiflexión al final del paso.' },
              { zone_id: 'lumbar', label: 'Columna Lumbar', eva: 2, quality: 'Tensión muscular', context: 'Bajo carga', notes: 'Sobrecarga leve por marcha con muleta en semanas previas.' },
            ]),
            rom_records_json: JSON.stringify([
              { id: 'rom-s1', date: '2026-11-10', joint: 'knee', side: 'Derecho', arom_deg: 95, prom_deg: 105, target_deg: 135, end_feel: 'Firme', mmt_grade: 3, pain_during_rom: true },
              { id: 'rom-s2', date: '2026-11-22', joint: 'knee', side: 'Derecho', arom_deg: 114, prom_deg: 122, target_deg: 135, end_feel: 'Firme', mmt_grade: 4, pain_during_rom: false },
              { id: 'rom-s3', date: '2026-12-06', joint: 'knee', side: 'Derecho', arom_deg: 128, prom_deg: 134, target_deg: 135, end_feel: 'Blando', mmt_grade: 4, pain_during_rom: false },
            ]),
            exercise_plan_json: JSON.stringify([
              { id: 'ex-s1', exercise_key: 'knee_flexion', name: 'Flexo-extensión Controlada de Rodilla', target_joint: 'Rodilla', sets: 3, reps: 15, hold_sec: 3, frequency: 'Diario', load: 'Tobillera 1 kg', phase: 'Fase 3 · Fortalecimiento', notes: 'Controlar fase excéntrica en 3 segundos.' },
              { id: 'ex-s2', exercise_key: 'functional_squat', name: 'Sentadilla Funcional Asistida (Media)', target_joint: 'Rodilla / Cadera', sets: 3, reps: 10, hold_sec: 2, frequency: '4 veces por semana', load: 'Peso corporal', phase: 'Fase 3 · Carga Progresiva', notes: 'Alinear rodilla con segundo dedo del pie sin valgo.' },
              { id: 'ex-s3', exercise_key: 'ankle_dorsiflexion', name: 'Movilización Activa de Tobillo (Dorsiflexión)', target_joint: 'Tobillo', sets: 3, reps: 15, hold_sec: 4, frequency: 'Diario', load: 'Banda elástica media', phase: 'Fase 3 · Marcha', notes: 'Talón apoyado en todo el recorrido.' },
            ]),
            soap_notes_json: JSON.stringify([
              {
                id: 'soap-s1',
                date: '2026-12-06',
                session_number: 7,
                subjective: 'Paciente camina sin muletas en interiores con buena confianza. Refiere molestia leve únicamente al bajar escaleras. Adherencia domiciliaria del 90 por ciento.',
                objective: 'Rodilla derecha AROM 128 grados, PROM 134 grados, fuerza cuádriceps Daniels 4+/5. EVA reposo 1/10, EVA carga 3/10. Aplicado TENS analgésico 15 min, liberación miofascial de tríceps sural y reeducación de marcha.',
                assessment: 'Consolidación funcional sobresaliente; simetría de marcha recuperada en un 88 por ciento.',
                plan: 'Iniciar propiocepción en superficie inestable y fortalecimiento excéntrico de cuádriceps/gemelos.',
                modalities: ['Electroterapia TENS', 'Terapia Manual', 'Reeducación de Marcha'],
                hep_adherence_pct: 90,
              },
            ]),
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }

    // 5. Crear citas demo de Fisioterapia si no existen para Licda. Camila
    const [existingAppts] = await queryInterface.sequelize.query(
      'SELECT id FROM appointments WHERE doctor_id = :doctorId LIMIT 1',
      { replacements: { doctorId } }
    );
    if (existingAppts.length === 0 && p1) {
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      tomorrow.setHours(9, 30, 0, 0);
      const dayAfter = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      dayAfter.setHours(14, 0, 0, 0);

      const appts = [
        {
          tenant_id: 1,
          patient_id: p1,
          doctor_id: doctorId,
          medical_area: 'Fisioterapia y Rehabilitación Funcional',
          scheduled_at: tomorrow,
          duration_minutes: 45,
          modality: 'in_person',
          location_or_link: 'Cabina de Fisioterapia 01 · Gimnasio Terapéutico',
          reason: 'Sesión #6 — Movilización de antebrazo/codo derecho y control goniométrico 3D',
          preparation_notes: 'Traer ropa cómoda de manga corta.',
          status: 'confirmed',
          attendance_status: 'pending',
          reminder_sent: true,
          created_at: now,
          updated_at: now,
        },
      ];
      if (p2) {
        appts.push({
          tenant_id: 1,
          patient_id: p2,
          doctor_id: doctorId,
          medical_area: 'Fisioterapia y Rehabilitación Funcional',
          scheduled_at: dayAfter,
          duration_minutes: 45,
          modality: 'in_person',
          location_or_link: 'Cabina de Fisioterapia 02 · Reeducación de Marcha',
          reason: 'Sesión #8 — Fortalecimiento excéntrico de rodilla y propiocepción de tibia derecha',
          preparation_notes: 'Traer tenis deportivos y pantaloneta.',
          status: 'scheduled',
          attendance_status: 'pending',
          reminder_sent: false,
          created_at: now,
          updated_at: now,
        });
      }
      await queryInterface.bulkInsert('appointments', appts);
    }
  },

  async down(queryInterface) {
    const [users] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'camila.vargas@higea.cr' LIMIT 1"
    );
    if (users.length > 0) {
      const doctorId = users[0].id;
      await queryInterface.sequelize.query('DELETE FROM appointments WHERE doctor_id = :doctorId', { replacements: { doctorId } });
      await queryInterface.sequelize.query('DELETE FROM physio_records WHERE doctor_id = :doctorId', { replacements: { doctorId } });
      await queryInterface.sequelize.query('DELETE FROM doctor_patients WHERE doctor_id = :doctorId', { replacements: { doctorId } });
      await queryInterface.sequelize.query('DELETE FROM user_roles WHERE user_id = :doctorId', { replacements: { doctorId } });
      await queryInterface.sequelize.query('DELETE FROM users WHERE id = :doctorId', { replacements: { doctorId } });
    }
  },
};
