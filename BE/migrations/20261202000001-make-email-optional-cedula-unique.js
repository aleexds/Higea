'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Permitir email NULL (manteniendo unicidad cuando sí se provea)
    await queryInterface.changeColumn('users', 'email', {
      type: Sequelize.STRING(150),
      allowNull: true,
    });

    // 2. Hacer cedula única para permitir acceso por cédula sin correo (adultos mayores)
    await queryInterface.changeColumn('users', 'cedula', {
      type: Sequelize.STRING(25),
      allowNull: true,
    });

    await queryInterface.addIndex('users', ['cedula'], {
      unique: true,
      name: 'users_cedula_unique',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeIndex('users', 'users_cedula_unique');
    await queryInterface.changeColumn('users', 'email', {
      type: Sequelize.STRING(150),
      allowNull: false,
    });
  },
};
