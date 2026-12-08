'use strict';

/**
 * Seeder de Evolución Longitudinal (Fractura Aguda -> Control en Yeso 4 semanas -> Consolidación 3 meses)
 * Asignado a la paciente Sofía Ramírez Quesada (EXP-2026-0002) para el Comparador Longitudinal 3D + IA.
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const day0 = new Date(now.getTime() - 90 * 24 * 3600 * 1000); // Hace 3 meses (Día 0)
    const week4 = new Date(now.getTime() - 62 * 24 * 3600 * 1000); // A las 4 semanas (Control en Yeso)
    const month3 = new Date(now.getTime() - 2 * 24 * 3600 * 1000); // A los 3 meses (Consolidación Ósea)

    const [pats] = await queryInterface.sequelize.query(
      "SELECT p.id FROM patients p JOIN users u ON u.id = p.user_id WHERE u.email = 'sofia.ramirez@higea.cr' LIMIT 1"
    );
    if (!pats.length) return;
    const patientId = pats[0].id;

    // 1. Fechar la fractura inicial de tibia derecha (Día 0 = hace 3 meses) y etiquetar fase 'acute'
    const [baseStudies] = await queryInterface.sequelize.query(
      "SELECT id, metadata FROM diagnostic_studies WHERE patient_id = :pid AND title LIKE '%Fractura Oblicua de Tibia%' LIMIT 1",
      { replacements: { pid: patientId } }
    );
    if (baseStudies.length > 0) {
      const base = baseStudies[0];
      let meta = {};
      try {
        meta = typeof base.metadata === 'string' ? JSON.parse(base.metadata) : base.metadata || {};
      } catch {
        meta = {};
      }
      meta.longitudinal_group = 'sofia_tibia_right_2026';
      meta.healing_stage = 'acute';
      meta.weeks_post_injury = 0;
      meta.displacement_mm = 7.8;
      meta.angulation_deg = 4.2;
      meta.callus_grade = 'Sin callo (fase aguda)';
      if (meta.pathology) meta.pathology.healing_stage = 'acute';
      if (meta.ai_blueprint?.pathology) meta.ai_blueprint.pathology.healing_stage = 'acute';

      await queryInterface.sequelize.query(
        'UPDATE diagnostic_studies SET performed_at = :dt, metadata = :meta, updated_at = :now WHERE id = :id',
        { replacements: { dt: day0, meta: JSON.stringify(meta), now, id: base.id } }
      );
    }

    // 2. Crear Control 1: Control en Yeso a las 4 semanas (1 mes)
    const castTitle = 'Rayos X Digital · Pierna Derecha — Control en Yeso (4 Semanas · Reducción Estable)';
    const castMeta = {
      region: 'Extremidades / Traumatología',
      body_part: 'Pierna Derecha (Tibia / Peroné)',
      projection: 'AP + Lateral',
      laterality: 'Derecha',
      kvp: 62,
      mas: 6.5,
      anatomy_mode: 'xray_leg',
      has_3d_model: true,
      saved_3d_at: week4.toISOString(),
      longitudinal_group: 'sofia_tibia_right_2026',
      healing_stage: 'cast_control',
      weeks_post_injury: 4,
      displacement_mm: 2.1,
      angulation_deg: 1.2,
      callus_grade: 'Callo blando fibrocartilaginoso incipiente',
      clinical_indication: 'Control radiográfico a las 4 semanas bajo inmovilización con yeso ortopédico tras reducción cerrada de fractura diafisaria de tibia derecha.',
      pathology: {
        has_pathology: true,
        pathology_type: 'fracture',
        healing_stage: 'cast_control',
        weeks_post_injury: 4,
        severity: 'moderate',
        side: 'right',
        target_bones: ['right-tibia'],
        fracture_y_norm: 0.48,
        displacement_x: -0.007,
        displacement_z: -0.007,
        angulation_deg: 1.2,
        oblique_slope: 0.54,
        title: 'Control en Yeso (4 Semanas) · Reducción Estable y Callo Blando',
        clinical_summary:
          'Reducción cerrada mantenida bajo yeso ortopédico (corrección del 73 % del desplazamiento inicial), formación de callo blando periférico y peroné derecho íntegro.',
      },
      ai_blueprint: {
        anatomy_mode: 'xray_leg',
        anatomy_label: 'Radiografía Digital — Control en Yeso (4 Semanas)',
        xray_region_id: 'Extremidades / Traumatología',
        laterality: 'Derecha',
        pathology: {
          has_pathology: true,
          pathology_type: 'fracture',
          healing_stage: 'cast_control',
          weeks_post_injury: 4,
          severity: 'moderate',
          side: 'right',
          target_bones: ['right-tibia'],
          fracture_y_norm: 0.48,
          displacement_x: -0.007,
          displacement_z: -0.007,
          angulation_deg: 1.2,
          oblique_slope: 0.54,
          title: 'Control en Yeso (4 Semanas) · Reducción Estable y Callo Blando',
          clinical_summary:
            'Reducción cerrada mantenida bajo yeso ortopédico (corrección del 73 % del desplazamiento inicial), formación de callo blando periférico y peroné derecho íntegro.',
        },
      },
    };

    // 3. Crear Control 2: Recuperación y Consolidación Ósea a los 3 meses (12 semanas)
    const healedTitle = 'Rayos X Digital · Pierna Derecha — Control de Recuperación (3 Meses · Consolidación Ósea)';
    const healedMeta = {
      region: 'Extremidades / Traumatología',
      body_part: 'Pierna Derecha (Tibia / Peroné)',
      projection: 'AP + Lateral',
      laterality: 'Derecha',
      kvp: 60,
      mas: 6,
      anatomy_mode: 'xray_leg',
      has_3d_model: true,
      saved_3d_at: month3.toISOString(),
      longitudinal_group: 'sofia_tibia_right_2026',
      healing_stage: 'consolidated',
      weeks_post_injury: 12,
      displacement_mm: 0.4,
      angulation_deg: 0.5,
      callus_grade: 'Callo cortical maduro y remodelado (4/4 corticales)',
      clinical_indication: 'Control radiográfico a los 3 meses (12 semanas) post-retiro de yeso para confirmar consolidación ósea y alta a carga completa.',
      pathology: {
        has_pathology: true,
        pathology_type: 'healed_fracture',
        healing_stage: 'consolidated',
        weeks_post_injury: 12,
        severity: 'normal',
        side: 'right',
        target_bones: ['right-tibia'],
        fracture_y_norm: 0.48,
        displacement_x: 0,
        displacement_z: 0,
        angulation_deg: 0.5,
        title: 'Consolidación Ósea Completa (3 Meses) · Callo Remodelado',
        clinical_summary:
          'Consolidación cortical completa en las 4 corticales de la diáfisis tibial derecha con callo óseo remodelado, eje anatómico restaurado y aptitud para carga progresiva total.',
      },
      ai_blueprint: {
        anatomy_mode: 'xray_leg',
        anatomy_label: 'Radiografía Digital — Control de Recuperación (3 Meses)',
        xray_region_id: 'Extremidades / Traumatología',
        laterality: 'Derecha',
        pathology: {
          has_pathology: true,
          pathology_type: 'healed_fracture',
          healing_stage: 'consolidated',
          weeks_post_injury: 12,
          severity: 'normal',
          side: 'right',
          target_bones: ['right-tibia'],
          fracture_y_norm: 0.48,
          displacement_x: 0,
          displacement_z: 0,
          angulation_deg: 0.5,
          title: 'Consolidación Ósea Completa (3 Meses) · Callo Remodelado',
          clinical_summary:
            'Consolidación cortical completa en las 4 corticales de la diáfisis tibial derecha con callo óseo remodelado, eje anatómico restaurado y aptitud para carga progresiva total.',
        },
      },
    };

    for (const item of [
      { title: castTitle, meta: castMeta, performed_at: week4 },
      { title: healedTitle, meta: healedMeta, performed_at: month3 },
    ]) {
      const [exists] = await queryInterface.sequelize.query(
        'SELECT id FROM diagnostic_studies WHERE patient_id = :pid AND title = :title LIMIT 1',
        { replacements: { pid: patientId, title: item.title } }
      );
      if (exists.length === 0) {
        await queryInterface.bulkInsert('diagnostic_studies', [
          {
            tenant_id: 1,
            patient_id: patientId,
            modality: 'xray',
            title: item.title,
            metadata: JSON.stringify(item.meta),
            performed_at: item.performed_at,
            status: 'reported',
            created_at: item.performed_at,
            updated_at: now,
          },
        ]);
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      "DELETE FROM diagnostic_studies WHERE title LIKE '%Control en Yeso (4 Semanas%' OR title LIKE '%Control de Recuperación (3 Meses%'"
    );
  },
};
