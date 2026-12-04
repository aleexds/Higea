'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('appointments');

    if (!table.medical_area) {
      await queryInterface.addColumn('appointments', 'medical_area', {
        type: Sequelize.STRING(100),
        allowNull: true,
        after: 'doctor_id',
      });
    }

    if (!table.attendance_status) {
      await queryInterface.addColumn('appointments', 'attendance_status', {
        type: Sequelize.ENUM('pending', 'present', 'absent'),
        allowNull: false,
        defaultValue: 'pending',
        after: 'status',
      });
    }

    // Backfill inteligente de registros existentes en MySQL
    await queryInterface.sequelize.query(`
      UPDATE appointments a
      JOIN users u ON u.id = a.doctor_id
      SET a.medical_area = CASE
        WHEN LOWER(CONCAT(COALESCE(a.reason, ''), ' ', COALESCE(a.preparation_notes, ''))) REGEXP 'tor[aá]cic|pulmon|contraste' THEN 'Radiología'
        WHEN LOWER(CONCAT(COALESCE(a.reason, ''), ' ', COALESCE(a.preparation_notes, ''))) REGEXP 'metab[oó]lic|renal|hemograma' THEN 'Medicina Interna'
        WHEN LOWER(COALESCE(u.specialty, '')) REGEXP 'odont|ortodon|dent' THEN 'Ortodoncia'
        ELSE COALESCE(NULLIF(TRIM(u.specialty), ''), 'Medicina General')
      END
      WHERE a.medical_area IS NULL OR TRIM(a.medical_area) = ''
    `);

    await queryInterface.sequelize.query(`
      UPDATE appointments
      SET attendance_status = CASE
        WHEN status = 'completed' THEN 'present'
        WHEN status = 'no_show' THEN 'absent'
        ELSE 'pending'
      END
    `);

    const indexes = await queryInterface.showIndex('appointments');
    const hasAreaIdx = indexes.some((idx) => idx.name === 'idx_appointments_patient_area');
    if (!hasAreaIdx) {
      await queryInterface.addIndex('appointments', ['patient_id', 'medical_area'], {
        name: 'idx_appointments_patient_area',
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('appointments');
    if (indexes.some((idx) => idx.name === 'idx_appointments_patient_area')) {
      await queryInterface.removeIndex('appointments', 'idx_appointments_patient_area');
    }
    const table = await queryInterface.describeTable('appointments');
    if (table.attendance_status) {
      await queryInterface.removeColumn('appointments', 'attendance_status');
    }
    if (table.medical_area) {
      await queryInterface.removeColumn('appointments', 'medical_area');
    }
  },
};
