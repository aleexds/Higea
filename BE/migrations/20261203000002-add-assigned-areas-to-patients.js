'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('patients', 'assigned_areas', {
      type: Sequelize.JSON,
      allowNull: true,
      defaultValue: null,
      comment: 'Áreas clínicas donde el paciente ha sido agregado por un médico (NULL al registrarse)',
    });

    // Sincronizar pacientes que ya pertenecen activamente a la cartera de un médico según su especialidad
    await queryInterface.sequelize.query(`
      UPDATE patients p
      INNER JOIN doctor_patients dp ON dp.patient_id = p.id AND dp.status = 'active'
      INNER JOIN users doc ON doc.id = dp.doctor_id
      SET p.assigned_areas = JSON_ARRAY(COALESCE(NULLIF(TRIM(doc.specialty), ''), 'Medicina General'))
      WHERE p.assigned_areas IS NULL
    `);
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('patients', 'assigned_areas');
  },
};
