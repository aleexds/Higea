'use strict';

const bcrypt = require('bcrypt');
const { buildStructuredClinicalPreReport } = require('../services/agents/radiologyPreAnalysis.agent');

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const passwordHash = await bcrypt.hash('Higea2026!', 10);

    // 1. Localizar al Dr. Roberto Méndez Alvarado (Imágenes Médicas)
    const [doctors] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'roberto.mendez@higea.cr' LIMIT 1"
    );
    const doctorId = doctors[0]?.id || 2;

    // 2. Crear segundo paciente de prueba: Sofía Ramírez Quesada
    const [existingUsers] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'sofia.ramirez@higea.cr' LIMIT 1"
    );

    let userId;
    if (existingUsers.length > 0) {
      userId = existingUsers[0].id;
    } else {
      await queryInterface.bulkInsert('users', [
        {
          tenant_id: 1,
          full_name: 'Sofía Ramírez Quesada',
          email: 'sofia.ramirez@higea.cr',
          cedula: '1-1642-0891',
          phone: '+506 8714-5520',
          password_hash: passwordHash,
          status: 'active',
          created_at: now,
          updated_at: now,
        },
      ]);
      const [created] = await queryInterface.sequelize.query(
        "SELECT id FROM users WHERE email = 'sofia.ramirez@higea.cr' LIMIT 1"
      );
      userId = created[0].id;
    }

    // Asignar rol 'patient'
    const [patientRoles] = await queryInterface.sequelize.query(
      "SELECT id FROM roles WHERE name = 'patient' LIMIT 1"
    );
    if (patientRoles.length > 0) {
      const roleId = patientRoles[0].id;
      const [hasRole] = await queryInterface.sequelize.query(
        'SELECT id FROM user_roles WHERE user_id = :userId AND role_id = :roleId LIMIT 1',
        { replacements: { userId, roleId } }
      );
      if (hasRole.length === 0) {
        await queryInterface.bulkInsert('user_roles', [
          { user_id: userId, role_id: roleId, assigned_at: now },
        ]);
      }
    }

    // 3. Crear perfil en `patients`
    const [existingPatients] = await queryInterface.sequelize.query(
      'SELECT id FROM patients WHERE user_id = :userId LIMIT 1',
      { replacements: { userId } }
    );

    let patientId;
    const patientProfile = {
      tenant_id: 1,
      user_id: userId,
      medical_record_number: 'EXP-2026-0002',
      date_of_birth: '1991-06-14',
      gender: 'F',
      blood_type: 'A+',
      allergies: 'Penicilina (rash cutáneo leve)',
      chronic_conditions: 'Migraña episódica controlada',
      clinical_status: 'observation',
      insurance_info: 'INS Seguro Médico Privado · Póliza #88412',
      emergency_contact: 'Daniel Ramírez (Hermano) · +506 8821-9043',
      assigned_areas: JSON.stringify(['Imágenes Médicas']),
      created_at: now,
      updated_at: now,
    };

    if (existingPatients.length > 0) {
      patientId = existingPatients[0].id;
    } else {
      await queryInterface.bulkInsert('patients', [patientProfile]);
      const [createdP] = await queryInterface.sequelize.query(
        'SELECT id FROM patients WHERE user_id = :userId LIMIT 1',
        { replacements: { userId } }
      );
      patientId = createdP[0].id;
    }

    // 4. Vincular a la cartera del Dr. Roberto Méndez Alvarado
    const [links] = await queryInterface.sequelize.query(
      'SELECT id FROM doctor_patients WHERE doctor_id = :doctorId AND patient_id = :patientId LIMIT 1',
      { replacements: { doctorId, patientId } }
    );
    if (links.length === 0) {
      await queryInterface.bulkInsert('doctor_patients', [
        {
          doctor_id: doctorId,
          patient_id: patientId,
          is_primary: true,
          status: 'active',
          assigned_at: now,
        },
      ]);
    }

    // 5. Asignar 4 estudios de imágenes médicas con modelos 3D persistidos y pre-informes estructurados IA
    const testStudies = [
      {
        modality: 'xray',
        title: 'Rayos X Digital · Pierna Derecha — Fractura Oblicua de Tibia (Peroné Íntegro)',
        reportStatus: 'pending_validation',
        clinicalNotes: 'Trauma deportivo en pierna derecha con impotencia funcional y dolor localizado en tercio medio.',
        metadata: {
          region: 'Extremidades / Traumatología',
          body_part: 'Pierna Derecha (Tibia / Peroné)',
          projection: 'AP + Lateral',
          laterality: 'Derecha',
          kvp: 60,
          mas: 6,
          anatomy_mode: 'xray_leg',
          has_3d_model: true,
          saved_3d_at: now.toISOString(),
          pathology: {
            has_pathology: true,
            pathology_type: 'fracture',
            severity: 'high',
            side: 'right',
            target_bones: ['right-tibia'],
            bone_fractures: [
              {
                bone: 'right-tibia',
                fracture_y_norm: 0.48,
                displacement_x: -0.024,
                displacement_z: -0.026,
                angulation_deg: 4,
                oblique_slope: 0.54,
                has_splinters: false,
              },
            ],
            fracture_y_norm: 0.48,
            displacement_x: -0.024,
            displacement_z: -0.026,
            angulation_deg: 4,
            oblique_slope: 0.54,
            title: 'Fractura de Tibia Derecha (Tercio Medio)',
            clinical_summary:
              'Trazo de fractura diafisaria oblicua en tercio medio de tibia derecha con desplazamiento lateral y posterior; peroné derecho continuo e íntegro.',
          },
          ai_blueprint: {
            anatomy_mode: 'xray_leg',
            anatomy_label: 'Radiografía Digital — Pierna Derecha (Tibia y Peroné)',
            xray_region_id: 'Extremidades / Traumatología',
            laterality: 'Derecha',
            pathology: {
              has_pathology: true,
              pathology_type: 'fracture',
              severity: 'high',
              side: 'right',
              target_bones: ['right-tibia'],
              fracture_y_norm: 0.48,
              displacement_x: -0.024,
              displacement_z: -0.026,
              angulation_deg: 4,
              oblique_slope: 0.54,
              title: 'Fractura de Tibia Derecha (Tercio Medio)',
              clinical_summary:
                'Trazo de fractura diafisaria oblicua en tercio medio de tibia derecha con desplazamiento lateral y posterior; peroné derecho continuo e íntegro.',
            },
          },
        },
      },
      {
        modality: 'xray',
        title: 'Rayos X Digital · Columna Lumbar — Compresión Vertebral L2 (~45%)',
        reportStatus: 'pending_validation',
        clinicalNotes: 'Lumbalgia aguda tras caída de altura; sin déficit motor distal.',
        metadata: {
          region: 'Columna Cervical / Lumbar',
          body_part: 'Columna Lumbar (L2)',
          projection: 'AP + Lateral',
          laterality: 'Bilateral / No aplica',
          kvp: 82,
          mas: 28,
          anatomy_mode: 'xray_spine',
          has_3d_model: true,
          saved_3d_at: now.toISOString(),
          pathology: {
            has_pathology: true,
            pathology_type: 'fracture',
            severity: 'high',
            side: 'midline',
            spine_region: 'lumbar',
            vertebra_level: 'L2',
            target_bones: ['L2'],
            compression_pct: 45,
            kyphosis_deg: 14,
            title: 'Compresión / Acuñamiento Vertebral L2 (~45%)',
            clinical_summary:
              'Pérdida de altura del muro anterior de L2 (~45%) con cifosis segmentaria focal y muro posterior vertebral alineado.',
          },
          ai_blueprint: {
            anatomy_mode: 'xray_spine',
            anatomy_label: 'Radiografía Digital — Columna Lumbar',
            xray_region_id: 'Columna Cervical / Lumbar',
            laterality: 'Bilateral / No aplica',
            pathology: {
              has_pathology: true,
              pathology_type: 'fracture',
              severity: 'high',
              side: 'midline',
              spine_region: 'lumbar',
              vertebra_level: 'L2',
              target_bones: ['L2'],
              compression_pct: 45,
              kyphosis_deg: 14,
              title: 'Compresión / Acuñamiento Vertebral L2 (~45%)',
              clinical_summary:
                'Pérdida de altura del muro anterior de L2 (~45%) con cifosis segmentaria focal y muro posterior vertebral alineado.',
            },
          },
        },
      },
      {
        modality: 'ultrasound',
        title: 'Ultrasonido General · Abdomen Completo — Colelitiasis (~18 mm)',
        reportStatus: 'pending_validation',
        clinicalNotes: 'Dolor cólico posprandial en hipocondrio derecho con náuseas.',
        metadata: {
          submodality: 'Ultrasonido General',
          region: 'Abdomen Completo',
          body_part: 'Abdomen Superior / Vesícula Biliar',
          anatomy_mode: 'ultrasound_general',
          has_3d_model: true,
          saved_3d_at: now.toISOString(),
          pathology: {
            has_pathology: true,
            pathology_type: 'cholelithiasis',
            severity: 'high',
            side: 'right',
            organ: 'gallbladder',
            stone_mm: 18,
            distended_wall: true,
            has_acoustic_shadow: true,
            title: 'Colelitiasis · Lito Vesicular Impactado (~18 mm)',
            clinical_summary:
              'Cálculo calcificado único de ~18 mm impactado en cuello/bacinete de vesícula biliar distendida con sombra acústica posterior nítida; hígado conservado.',
          },
          ai_blueprint: {
            anatomy_mode: 'ultrasound_general',
            anatomy_label: 'Ultrasonido General — Abdomen Completo',
            general_region: 'Abdomen Completo',
            pathology: {
              has_pathology: true,
              pathology_type: 'cholelithiasis',
              severity: 'high',
              side: 'right',
              organ: 'gallbladder',
              stone_mm: 18,
              distended_wall: true,
              has_acoustic_shadow: true,
              title: 'Colelitiasis · Lito Vesicular Impactado (~18 mm)',
              clinical_summary:
                'Cálculo calcificado único de ~18 mm impactado en cuello/bacinete de vesícula biliar distendida con sombra acústica posterior nítida; hígado conservado.',
            },
          },
        },
      },
      {
        modality: 'ct',
        title: 'TAC Abdomen Contrastado — Lesiones Quísticas Hepatorrenales (4 Quistes)',
        reportStatus: 'approved',
        clinicalNotes: 'Control tomográfico de hallazgos incidentales hepatorrenales.',
        metadata: {
          submodality: 'Tomografía Axial Computarizada (TAC)',
          region: 'Abdomen Completo',
          body_part: 'Abdomen Superior (CT)',
          contrast: true,
          anatomy_mode: 'ct_abdomen',
          has_3d_model: true,
          saved_3d_at: now.toISOString(),
          pathology: {
            has_pathology: true,
            pathology_type: 'cysts',
            severity: 'moderate',
            side: 'bilateral',
            cysts: [
              { organ: 'liver', side: 'right', position: 'anterior_right_lobe', radius_mm: 42, label: 'Quiste Hepático Simple (Lóbulo Derecho)' },
              { organ: 'kidney-r', side: 'right', position: 'posterior_exophytic', radius_mm: 28, label: 'Quiste Cortical Exofítico Posterior (Riñón Derecho)' },
              { organ: 'kidney-l', side: 'left', position: 'intraparenchymal_upper', radius_mm: 20, label: 'Quiste Intraparenquimatoso Superior (Riñón Izquierdo)' },
              { organ: 'kidney-l', side: 'left', position: 'intraparenchymal_lower', radius_mm: 18, label: 'Quiste Intraparenquimatoso Inferior (Riñón Izquierdo)' },
            ],
            title: 'Lesiones Quísticas Hepatorrenales (4 Quistes)',
            clinical_summary:
              'Quiste hepático simple en segmento anterior derecho, quiste cortical exofítico posterior derecho y dos quistes intraparenquimatosos en riñón izquierdo.',
          },
          ai_blueprint: {
            anatomy_mode: 'ct_abdomen',
            anatomy_label: 'Tomografía Axial Computarizada — Abdomen',
            general_region: 'Abdomen Completo',
            pathology: {
              has_pathology: true,
              pathology_type: 'cysts',
              severity: 'moderate',
              side: 'bilateral',
              cysts: [
                { organ: 'liver', side: 'right', position: 'anterior_right_lobe', radius_mm: 42, label: 'Quiste Hepático Simple (Lóbulo Derecho)' },
                { organ: 'kidney-r', side: 'right', position: 'posterior_exophytic', radius_mm: 28, label: 'Quiste Cortical Exofítico Posterior (Riñón Derecho)' },
                { organ: 'kidney-l', side: 'left', position: 'intraparenchymal_upper', radius_mm: 20, label: 'Quiste Intraparenquimatoso Superior (Riñón Izquierdo)' },
                { organ: 'kidney-l', side: 'left', position: 'intraparenchymal_lower', radius_mm: 18, label: 'Quiste Intraparenquimatoso Inferior (Riñón Izquierdo)' },
              ],
              title: 'Lesiones Quísticas Hepatorrenales (4 Quistes)',
              clinical_summary:
                'Quiste hepático simple en segmento anterior derecho, quiste cortical exofítico posterior derecho y dos quistes intraparenquimatosos en riñón izquierdo.',
            },
          },
        },
      },
    ];

    for (const st of testStudies) {
      const [exists] = await queryInterface.sequelize.query(
        'SELECT id FROM diagnostic_studies WHERE patient_id = :pid AND title = :title LIMIT 1',
        { replacements: { pid: patientId, title: st.title } }
      );
      let studyId;
      if (exists.length > 0) {
        studyId = exists[0].id;
      } else {
        await queryInterface.bulkInsert('diagnostic_studies', [
          {
            tenant_id: 1,
            patient_id: patientId,
            modality: st.modality,
            title: st.title,
            metadata: JSON.stringify(st.metadata),
            performed_at: now,
            status: st.reportStatus === 'approved' ? 'reported' : 'pre_analyzed',
            created_at: now,
            updated_at: now,
          },
        ]);
        const [createdSt] = await queryInterface.sequelize.query(
          'SELECT id FROM diagnostic_studies WHERE patient_id = :pid AND title = :title LIMIT 1',
          { replacements: { pid: patientId, title: st.title } }
        );
        studyId = createdSt[0].id;
      }

      // Crear pre-informe estructurado IA si no existe reporte para este estudio
      const [repExists] = await queryInterface.sequelize.query(
        'SELECT id FROM diagnostic_reports WHERE study_id = :sid LIMIT 1',
        { replacements: { sid: studyId } }
      );
      if (repExists.length === 0) {
        const pre = buildStructuredClinicalPreReport({
          study: { id: studyId, modality: st.modality, title: st.title },
          meta: st.metadata,
          patient: patientProfile,
          clinicalNotes: st.clinicalNotes,
        });
        const formattedFindings = `TÉCNICA:\n${pre.technique}\n\nHALLAZGOS:\n${pre.structured_findings.map((f, i) => `${i + 1}. ${f}`).join('\n')}`;
        const formattedConclusion = `${pre.impression}\n\nRECOMENDACIONES:\n${pre.recommendations.map((r) => `• ${r}`).join('\n')}`;

        await queryInterface.bulkInsert('diagnostic_reports', [
          {
            study_id: studyId,
            patient_id: patientId,
            doctor_id: doctorId,
            ai_draft: pre.draft_text,
            findings: formattedFindings,
            conclusion: formattedConclusion,
            priority: pre.suggested_priority,
            status: st.reportStatus,
            validated_by: st.reportStatus === 'approved' ? doctorId : null,
            validated_at: st.reportStatus === 'approved' ? now : null,
            created_at: now,
            updated_at: now,
          },
        ]);
      }
    }
  },

  async down(queryInterface) {
    const [users] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE email = 'sofia.ramirez@higea.cr' LIMIT 1"
    );
    if (!users.length) return;
    const uid = users[0].id;
    const [pats] = await queryInterface.sequelize.query(
      'SELECT id FROM patients WHERE user_id = :uid LIMIT 1',
      { replacements: { uid } }
    );
    if (pats.length) {
      const pid = pats[0].id;
      await queryInterface.sequelize.query('DELETE FROM diagnostic_reports WHERE patient_id = :pid', { replacements: { pid } });
      await queryInterface.sequelize.query('DELETE FROM diagnostic_studies WHERE patient_id = :pid', { replacements: { pid } });
      await queryInterface.sequelize.query('DELETE FROM doctor_patients WHERE patient_id = :pid', { replacements: { pid } });
      await queryInterface.sequelize.query('DELETE FROM patients WHERE id = :pid', { replacements: { pid } });
    }
    await queryInterface.sequelize.query('DELETE FROM user_roles WHERE user_id = :uid', { replacements: { uid } });
    await queryInterface.sequelize.query('DELETE FROM users WHERE id = :uid', { replacements: { uid } });
  },
};
