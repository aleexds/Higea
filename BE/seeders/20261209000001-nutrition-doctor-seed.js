'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Higea2026!', 10);

    // 0. Crear tabla nutrition_records si no existe
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS nutrition_records (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        patient_id INT UNSIGNED NOT NULL UNIQUE,
        tenant_id INT UNSIGNED NULL,
        doctor_id INT UNSIGNED NULL,
        primary_goal VARCHAR(255) NULL,
        dietary_pattern VARCHAR(100) NOT NULL DEFAULT 'Mediterránea balanceada',
        activity_level VARCHAR(30) NOT NULL DEFAULT 'moderate',
        weight_kg DECIMAL(5,2) NOT NULL DEFAULT 70.00,
        height_cm DECIMAL(5,1) NOT NULL DEFAULT 170.0,
        waist_cm DECIMAL(5,1) NOT NULL DEFAULT 84.0,
        hip_cm DECIMAL(5,1) NOT NULL DEFAULT 96.0,
        body_fat_pct DECIMAL(4,1) NOT NULL DEFAULT 24.0,
        muscle_mass_pct DECIMAL(4,1) NOT NULL DEFAULT 38.0,
        visceral_fat_level INT NOT NULL DEFAULT 7,
        water_pct DECIMAL(4,1) NOT NULL DEFAULT 55.0,
        kcal_target INT NOT NULL DEFAULT 1950,
        protein_g INT NOT NULL DEFAULT 120,
        carbs_g INT NOT NULL DEFAULT 200,
        fat_g INT NOT NULL DEFAULT 65,
        fiber_g INT NOT NULL DEFAULT 30,
        water_ml_target INT NOT NULL DEFAULT 2400,
        allergies_intolerances TEXT NULL,
        clinical_precautions TEXT NULL,
        ai_nutrition_summary TEXT NULL,
        anthropometry_history_json JSON NULL,
        biochemical_markers_json JSON NULL,
        meal_plan_json JSON NULL,
        food_diary_notes_json JSON NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_nutrition_doctor (doctor_id),
        CONSTRAINT fk_nutrition_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 1. Crear o actualizar al Nutricionista Clínico: Lic. Andrés Alfaro Jiménez
    const [existingUsers] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'andres.alfaro@higea.cr' LIMIT 1"
    );

    let doctorId;
    if (existingUsers.length > 0) {
      doctorId = existingUsers[0].id;
      await queryInterface.sequelize.query(
        "UPDATE users SET specialty = 'Nutrición Clínica y Metabolismo', status = 'active', updated_at = :now WHERE id = :id",
        { replacements: { now, id: doctorId } }
      );
    } else {
      await queryInterface.bulkInsert('users', [
        {
          tenant_id: 1,
          full_name: 'Lic. Andrés Alfaro Jiménez',
          email: 'andres.alfaro@higea.cr',
          cedula: '1-1648-0529',
          phone: '+506 8834-7210',
          specialty: 'Nutrición Clínica y Metabolismo',
          password_hash: passwordHash,
          status: 'active',
          created_at: now,
          updated_at: now,
        },
      ]);
      const [created] = await queryInterface.sequelize.query(
        "SELECT id FROM users WHERE email = 'andres.alfaro@higea.cr' LIMIT 1"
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

    // 3. Vincular pacientes existentes (Carlos y Sofía) y añadir área 'Nutrición Clínica y Metabolismo'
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
      if (!currentAreas.some((a) => /nutrici[oó]n/i.test(String(a)))) {
        const nextAreas = [...currentAreas, 'Nutrición Clínica y Metabolismo'];
        await queryInterface.sequelize.query(
          'UPDATE patients SET assigned_areas = :areas, updated_at = :now WHERE id = :id',
          { replacements: { areas: JSON.stringify(nextAreas), now, id: p.id } }
        );
      }
    }

    const p1 = patients[0]?.id;
    const p2 = patients[1]?.id;

    // 4. Sembrar expediente de Nutrición para Carlos Morales Vega (Control glucémico y grasa visceral)
    if (p1) {
      const [ex1] = await queryInterface.sequelize.query(
        'SELECT id FROM nutrition_records WHERE patient_id = :pid LIMIT 1',
        { replacements: { pid: p1 } }
      );
      if (ex1.length === 0) {
        await queryInterface.bulkInsert('nutrition_records', [
          {
            patient_id: p1,
            tenant_id: 1,
            doctor_id: doctorId,
            primary_goal: 'Control glucémico (DM2) y reducción de grasa visceral preservando masa muscular',
            dietary_pattern: 'Bajo índice glucémico mediterráneo',
            activity_level: 'light',
            weight_kg: 84.2,
            height_cm: 174.0,
            waist_cm: 97.5,
            hip_cm: 101.0,
            body_fat_pct: 28.4,
            muscle_mass_pct: 37.8,
            visceral_fat_level: 12,
            water_pct: 52.4,
            kcal_target: 1850,
            protein_g: 130,
            carbs_g: 175,
            fat_g: 68,
            fiber_g: 34,
            water_ml_target: 2800,
            allergies_intolerances: 'Sin intolerancias alimentarias registradas (alergia farmacológica a Penicilina)',
            clinical_precautions: 'Diabetes Mellitus tipo 2 en control: fraccionar carbohidratos complejos en 5 tiempos, evitar azúcares libres y vigilar vitamina B12 por uso prolongado de metformina.',
            ai_nutrition_summary: 'Paciente en descenso sostenido de peso y circunferencia abdominal (-3.6 kg y -4.5 cm de cintura en 8 semanas) con preservación de masa muscular y mejor control posprandial.',
            anthropometry_history_json: JSON.stringify([
              { id: 'ant-1', date: '2026-10-12', weight_kg: 87.8, body_fat_pct: 30.8, muscle_mass_pct: 36.9, waist_cm: 102.0, visceral_fat_level: 14, bmi: 29.0 },
              { id: 'ant-2', date: '2026-11-02', weight_kg: 86.1, body_fat_pct: 29.7, muscle_mass_pct: 37.3, waist_cm: 100.0, visceral_fat_level: 13, bmi: 28.4 },
              { id: 'ant-3', date: '2026-11-23', weight_kg: 85.0, body_fat_pct: 29.0, muscle_mass_pct: 37.6, waist_cm: 98.5, visceral_fat_level: 12, bmi: 28.1 },
              { id: 'ant-4', date: '2026-12-09', weight_kg: 84.2, body_fat_pct: 28.4, muscle_mass_pct: 37.8, waist_cm: 97.5, visceral_fat_level: 12, bmi: 27.8 },
            ]),
            biochemical_markers_json: JSON.stringify({
              glucose_mg_dl: 112,
              hba1c_pct: 6.4,
              total_cholesterol: 194,
              ldl: 118,
              hdl: 46,
              triglycerides: 152,
              vitamin_d: 29,
              ferritin: 145,
              updated_at: '2026-12-01',
            }),
            meal_plan_json: JSON.stringify([
              {
                id: 'meal-1',
                slot: 'Desayuno',
                time: '07:00',
                title: 'Gallo pinto alto en fibra con huevos revueltos y aguacate',
                foods: '1/2 taza de gallo pinto con frijoles negros, 2 huevos revueltos con espinaca y tomate, 1/4 de aguacate Hass, café negro sin azúcar',
                kcal: 420,
                protein_g: 25,
                carbs_g: 38,
                fat_g: 18,
                fiber_g: 9,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 30, protein: 30, carbs: 25, fats: 15 },
                clinical_note: 'Combinación de proteína, fibra soluble y grasa monoinsaturada para atenuar el pico glucémico matutino.',
              },
              {
                id: 'meal-2',
                slot: 'Merienda AM',
                time: '10:00',
                title: 'Yogur griego natural con chía y fresas',
                foods: '150 g de yogur griego natural sin azúcar, 1 cucharada de chía hidratada, 1/2 taza de fresas picadas',
                kcal: 210,
                protein_g: 17,
                carbs_g: 16,
                fat_g: 8,
                fiber_g: 5,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 25, protein: 45, carbs: 20, fats: 10 },
                clinical_note: 'Aporta saciedad y probióticos sin elevar la insulina.',
              },
              {
                id: 'meal-3',
                slot: 'Almuerzo',
                time: '12:45',
                title: 'Casado metabólico con corvina a la plancha y ensalada verde',
                foods: '150 g de filete de corvina a la plancha, 1/2 taza de arroz integral, 1/2 taza de frijoles tiernos, 2 tazas de ensalada de repollo, pepino y zanahoria con limón y 1 cdta de aceite de oliva',
                kcal: 540,
                protein_g: 42,
                carbs_g: 52,
                fat_g: 17,
                fiber_g: 10,
                glycemic_load: 'Moderada-Baja',
                plate_split: { vegetables: 45, protein: 30, carbs: 18, fats: 7 },
                clinical_note: 'Estructura de Plato Saludable 50 % vegetales para control de HbA1c y triglicéridos.',
              },
              {
                id: 'meal-4',
                slot: 'Merienda PM',
                time: '16:00',
                title: 'Manzana verde con almendras naturales',
                foods: '1 manzana verde mediana con cáscara y 20 g de almendras naturales sin sal',
                kcal: 220,
                protein_g: 6,
                carbs_g: 25,
                fat_g: 11,
                fiber_g: 6,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 35, protein: 15, carbs: 30, fats: 20 },
                clinical_note: 'Previene ansiedad vespertina y mejora la sensibilidad a la insulina.',
              },
              {
                id: 'meal-5',
                slot: 'Cena',
                time: '19:15',
                title: 'Pechuga de pollo al romero con vegetales salteados y camote asado',
                foods: '140 g de pechuga de pollo a la plancha, 1.5 tazas de brócoli y zucchini salteados en 1 cdta de aceite de oliva, 90 g de camote horneado',
                kcal: 460,
                protein_g: 40,
                carbs_g: 44,
                fat_g: 14,
                fiber_g: 7,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 45, protein: 35, carbs: 13, fats: 7 },
                clinical_note: 'Cena ligera de digestión estable para favorecer glucemia en ayunas óptima.',
              },
            ]),
            food_diary_notes_json: JSON.stringify([
              {
                id: 'nut-note-1',
                date: '2026-12-09',
                session_number: 4,
                adherence_pct: 88,
                hydration_pct: 85,
                digestive_tolerance: 'Excelente',
                summary: 'El paciente mantiene muy buena adherencia al fraccionamiento de carbohidratos y refiere mayor energía en horas de la tarde sin episodios de hipoglucemia.',
                adjustments: 'Mantener 1850 kcal y priorizar ingesta de 2.8 L de agua diaria; solicitar perfil lipídico y vitamina B12 en control trimestral.',
              },
            ]),
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }

    // 5. Sembrar expediente de Nutrición para Sofía Ramírez Quesada (Recomposición corporal y soporte antiinflamatorio)
    if (p2) {
      const [ex2] = await queryInterface.sequelize.query(
        'SELECT id FROM nutrition_records WHERE patient_id = :pid LIMIT 1',
        { replacements: { pid: p2 } }
      );
      if (ex2.length === 0) {
        await queryInterface.bulkInsert('nutrition_records', [
          {
            patient_id: p2,
            tenant_id: 1,
            doctor_id: doctorId,
            primary_goal: 'Recomposición corporal, aumento de masa magra y alimentación antiinflamatoria',
            dietary_pattern: 'Mediterránea rica en omega-3 y proteína',
            activity_level: 'moderate',
            weight_kg: 62.5,
            height_cm: 165.0,
            waist_cm: 73.0,
            hip_cm: 96.5,
            body_fat_pct: 25.2,
            muscle_mass_pct: 36.4,
            visceral_fat_level: 5,
            water_pct: 56.8,
            kcal_target: 1780,
            protein_g: 118,
            carbs_g: 190,
            fat_g: 60,
            fiber_g: 28,
            water_ml_target: 2250,
            allergies_intolerances: 'Sensibilidad leve a lácteos enteros (tolera yogur griego y quesos maduros)',
            clinical_precautions: 'Asegurar aporte adecuado de proteína de alto valor biológico, vitamina D y calcio para salud ósea y muscular.',
            ai_nutrition_summary: 'Paciente normopeso con excelente respuesta a la recomposición corporal: incremento de 1.1 por ciento en masa muscular y descenso de 1.8 por ciento en grasa corporal en 6 semanas.',
            anthropometry_history_json: JSON.stringify([
              { id: 'ant-s1', date: '2026-10-25', weight_kg: 63.4, body_fat_pct: 27.0, muscle_mass_pct: 35.3, waist_cm: 75.5, visceral_fat_level: 6, bmi: 23.3 },
              { id: 'ant-s2', date: '2026-11-16', weight_kg: 62.9, body_fat_pct: 26.1, muscle_mass_pct: 35.9, waist_cm: 74.2, visceral_fat_level: 5, bmi: 23.1 },
              { id: 'ant-s3', date: '2026-12-09', weight_kg: 62.5, body_fat_pct: 25.2, muscle_mass_pct: 36.4, waist_cm: 73.0, visceral_fat_level: 5, bmi: 23.0 },
            ]),
            biochemical_markers_json: JSON.stringify({
              glucose_mg_dl: 88,
              hba1c_pct: 5.2,
              total_cholesterol: 176,
              ldl: 96,
              hdl: 64,
              triglycerides: 82,
              vitamin_d: 34,
              ferritin: 58,
              updated_at: '2026-11-28',
            }),
            meal_plan_json: JSON.stringify([
              {
                id: 'meal-s1',
                slot: 'Desayuno',
                time: '07:30',
                title: 'Tostada integral de aguacate con huevo pochado y semillas de cáñamo',
                foods: '2 rebanadas de pan masa madre integral, 1/3 aguacate, 2 huevos pochados, tomates cherry y 1 cda de semillas de cáñamo',
                kcal: 410,
                protein_g: 24,
                carbs_g: 36,
                fat_g: 19,
                fiber_g: 7,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 25, protein: 30, carbs: 28, fats: 17 },
                clinical_note: 'Excelente densidad nutricional y omega-3 para inicio del día.',
              },
              {
                id: 'meal-s2',
                slot: 'Almuerzo',
                time: '13:00',
                title: 'Bowl mediterráneo de salmón, quinoa y vegetales asados',
                foods: '140 g de salmón al horno, 3/4 taza de quinoa cocida, 1.5 tazas de espinaca, pepino, pimiento y garbanzos crocantes con aderezo de limón',
                kcal: 560,
                protein_g: 42,
                carbs_g: 52,
                fat_g: 20,
                fiber_g: 9,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 42, protein: 32, carbs: 18, fats: 8 },
                clinical_note: 'Rico en EPA/DHA antiinflamatorio y proteína completa para recuperación muscular.',
              },
              {
                id: 'meal-s3',
                slot: 'Merienda PM',
                time: '16:30',
                title: 'Batido verde proteico sin lactosa con banano y mantequilla de maní',
                foods: '250 ml de bebida de almendras sin azúcar, 1 scoop de proteína aislada, 1/2 banano congelado, 1 cdta de mantequilla de maní y espinaca',
                kcal: 330,
                protein_g: 28,
                carbs_g: 34,
                fat_g: 9,
                fiber_g: 5,
                glycemic_load: 'Moderada-Baja',
                plate_split: { vegetables: 20, protein: 45, carbs: 25, fats: 10 },
                clinical_note: 'Ideal como soporte posentrenamiento sin lactosa.',
              },
              {
                id: 'meal-s4',
                slot: 'Cena',
                time: '19:30',
                title: 'Tacos en hoja de lechuga con pavo molido, pico de gallo y arroz jazmín',
                foods: '130 g de pechuga de pavo salteada con cúrcuma, hojas de lechuga romana, pico de gallo fresco, 1/2 taza de arroz jazmín y 1/4 aguacate',
                kcal: 480,
                protein_g: 34,
                carbs_g: 48,
                fat_g: 12,
                fiber_g: 7,
                glycemic_load: 'Baja',
                plate_split: { vegetables: 40, protein: 34, carbs: 18, fats: 8 },
                clinical_note: 'Ligero, antiinflamatorio y balanceado en proteína nocturna.',
              },
            ]),
            food_diary_notes_json: JSON.stringify([
              {
                id: 'nut-note-s1',
                date: '2026-12-09',
                session_number: 3,
                adherence_pct: 92,
                hydration_pct: 90,
                digestive_tolerance: 'Muy buena sin lácteos enteros',
                summary: 'Excelente tolerancia digestiva tras sustituir leche entera por bebida de almendras y yogur griego. Mejora sostenida en composición corporal.',
                adjustments: 'Sostener ingesta proteica en 1.9 g/kg y continuar seguimiento mensual de composición 3D.',
              },
            ]),
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }

    // 6. Citas iniciales en Agenda de Nutrición
    if (p1 && p2) {
      const [existingAppts] = await queryInterface.sequelize.query(
        'SELECT id FROM appointments WHERE doctor_id = :doctorId LIMIT 1',
        { replacements: { doctorId } }
      );
      if (existingAppts.length === 0) {
        const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        tomorrow.setHours(9, 30, 0, 0);
        const dayAfter = new Date(now.getTime() + 48 * 60 * 60 * 1000);
        dayAfter.setHours(14, 0, 0, 0);
        await queryInterface.bulkInsert('appointments', [
          {
            tenant_id: 1,
            patient_id: p1,
            doctor_id: doctorId,
            scheduled_at: tomorrow,
            modality: 'in_person',
            medical_area: 'Nutrición Clínica y Metabolismo',
            reason: 'Control antropométrico 3D, revisión de HbA1c y ajuste de plan glucémico',
            status: 'confirmed',
            attendance_status: 'pending',
            preparation_notes: 'Acudir con 3 horas de ayuno ligero y sin ejercicio intenso previo para bioimpedancia.',
            created_at: now,
            updated_at: now,
          },
          {
            tenant_id: 1,
            patient_id: p2,
            doctor_id: doctorId,
            scheduled_at: dayAfter,
            modality: 'telehealth',
            medical_area: 'Nutrición Clínica y Metabolismo',
            reason: 'Seguimiento de recomposición corporal y rotación de menú antiinflamatorio',
            status: 'scheduled',
            attendance_status: 'pending',
            preparation_notes: 'Tener registro de alimentación de últimos 3 días disponible.',
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('DROP TABLE IF EXISTS nutrition_records');
  },
};
