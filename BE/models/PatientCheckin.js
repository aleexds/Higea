'use strict';

module.exports = (sequelize, DataTypes) => {
  const PatientCheckin = sequelize.define(
    'PatientCheckin',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      checkin_date: { type: DataTypes.DATEONLY, allowNull: false },
      meds_taken_json: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: [],
        get() {
          const raw = this.getDataValue('meds_taken_json');
          if (!raw) return [];
          if (Array.isArray(raw)) return raw;
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        },
      },
      total_meds: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      adherence_pct: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 100 },
      pain_level: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      energy_level: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 4 },
      mood: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'bien' },
      symptoms_json: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: [],
        get() {
          const raw = this.getDataValue('symptoms_json');
          if (!raw) return [];
          if (Array.isArray(raw)) return raw;
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        },
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      alert_level: {
        type: DataTypes.ENUM('none', 'watch', 'urgent'),
        allowNull: false,
        defaultValue: 'none',
      },
      alert_summary: { type: DataTypes.STRING(255), allowNull: true },
    },
    {
      tableName: 'patient_checkins',
      underscored: true,
      indexes: [
        { unique: true, fields: ['patient_id', 'checkin_date'] },
        { fields: ['alert_level', 'checkin_date'] },
      ],
    }
  );

  PatientCheckin.associate = (models) => {
    PatientCheckin.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
  };

  return PatientCheckin;
};
