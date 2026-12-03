'use strict';

module.exports = (sequelize, DataTypes) => {
  const DentalRecord = sequelize.define(
    'DentalRecord',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
      tenant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      doctor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      last_study_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      last_report_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      oral_health_score: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 100 },
      present_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 32 },
      missing_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      crooked_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      caries_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      occlusion_class: { type: DataTypes.STRING(255), allowNull: true },
      ai_summary: { type: DataTypes.TEXT, allowNull: true },
      clinical_notes: { type: DataTypes.TEXT, allowNull: true },
      teeth_json: { type: DataTypes.JSON, allowNull: false },
      reference_photos_json: {
        type: DataTypes.TEXT('long'),
        allowNull: true,
        get() {
          const raw = this.getDataValue('reference_photos_json');
          if (!raw) return [];
          if (Array.isArray(raw)) return raw;
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        },
        set(val) {
          if (!val || (Array.isArray(val) && val.length === 0)) {
            this.setDataValue('reference_photos_json', null);
          } else {
            this.setDataValue('reference_photos_json', typeof val === 'string' ? val : JSON.stringify(val));
          }
        },
      },
      treatment_plan_json: { type: DataTypes.JSON, allowNull: true },
    },
    { tableName: 'dental_records', underscored: true }
  );

  DentalRecord.associate = (models) => {
    DentalRecord.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
    DentalRecord.belongsTo(models.Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
    DentalRecord.belongsTo(models.User, { foreignKey: 'doctor_id', as: 'doctor' });
    DentalRecord.belongsTo(models.DiagnosticStudy, { foreignKey: 'last_study_id', as: 'lastStudy' });
    DentalRecord.belongsTo(models.DiagnosticReport, { foreignKey: 'last_report_id', as: 'lastReport' });
  };

  return DentalRecord;
};
