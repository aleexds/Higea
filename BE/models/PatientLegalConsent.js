'use strict';

module.exports = (sequelize, DataTypes) => {
  const PatientLegalConsent = sequelize.define(
    'PatientLegalConsent',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      consent_key: { type: DataTypes.STRING(60), allowNull: false },
      legal_basis: { type: DataTypes.STRING(180), allowNull: false },
      accepted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      version: { type: DataTypes.STRING(20), allowNull: false, defaultValue: '2026.1-CR' },
      ip_address: { type: DataTypes.STRING(64), allowNull: true },
      user_agent: { type: DataTypes.STRING(255), allowNull: true },
      accepted_at: { type: DataTypes.DATE, allowNull: true },
      revoked_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'patient_legal_consents',
      underscored: true,
      indexes: [{ unique: true, fields: ['patient_id', 'consent_key'] }],
    }
  );

  PatientLegalConsent.associate = (models) => {
    PatientLegalConsent.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
    PatientLegalConsent.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  };

  return PatientLegalConsent;
};
