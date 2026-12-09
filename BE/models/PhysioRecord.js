'use strict';

module.exports = (sequelize, DataTypes) => {
  const PhysioRecord = sequelize.define(
    'PhysioRecord',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
      tenant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      doctor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      primary_diagnosis: { type: DataTypes.STRING(255), allowNull: true },
      affected_side: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'Derecho' },
      sessions_completed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      sessions_planned: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 12 },
      eva_rest: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      eva_load: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      functional_scale_name: { type: DataTypes.STRING(60), allowNull: true, defaultValue: 'WOMAC' },
      functional_score: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },
      precautions: { type: DataTypes.TEXT, allowNull: true },
      ai_rehab_summary: { type: DataTypes.TEXT, allowNull: true },
      pain_zones_json: { type: DataTypes.JSON, allowNull: true },
      rom_records_json: { type: DataTypes.JSON, allowNull: true },
      exercise_plan_json: { type: DataTypes.JSON, allowNull: true },
      soap_notes_json: { type: DataTypes.JSON, allowNull: true },
    },
    { tableName: 'physio_records', underscored: true }
  );

  PhysioRecord.associate = (models) => {
    PhysioRecord.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
    PhysioRecord.belongsTo(models.Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
    PhysioRecord.belongsTo(models.User, { foreignKey: 'doctor_id', as: 'doctor' });
  };

  return PhysioRecord;
};
