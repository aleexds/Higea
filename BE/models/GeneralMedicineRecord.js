'use strict';

function parseJsonSafe(val, fallback) {
  if (val == null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

module.exports = (sequelize, DataTypes) => {
  const GeneralMedicineRecord = sequelize.define(
    'GeneralMedicineRecord',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
      tenant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
      doctor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },

      // Signos vitales actuales
      systolic_bp: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 120 },
      diastolic_bp: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 78 },
      heart_rate_bpm: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 72 },
      respiratory_rate: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 16 },
      temperature_c: { type: DataTypes.DECIMAL(4, 1), allowNull: true, defaultValue: 36.6 },
      spo2_pct: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 98 },
      blood_glucose_mg_dl: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 96 },
      weight_kg: { type: DataTypes.DECIMAL(5, 2), allowNull: true, defaultValue: 72.0 },
      height_cm: { type: DataTypes.DECIMAL(5, 1), allowNull: true, defaultValue: 170.0 },

      // Diagnóstico y motivo de consulta
      chief_complaint: { type: DataTypes.STRING(300), allowNull: true },
      primary_diagnosis: { type: DataTypes.STRING(280), allowNull: true },
      cie10_code: { type: DataTypes.STRING(24), allowNull: true },
      cardiovascular_risk_pct: { type: DataTypes.DECIMAL(4, 1), allowNull: true, defaultValue: 4.5 },
      clinical_alerts: { type: DataTypes.TEXT, allowNull: true },
      ai_clinical_summary: { type: DataTypes.TEXT, allowNull: true },

      // Hallazgos por sistema orgánico para el Gemelo Anatómico 3D
      system_findings_json: {
        type: DataTypes.JSON,
        allowNull: true,
        get() {
          return parseJsonSafe(this.getDataValue('system_findings_json'), {});
        },
      },

      // Recetas electrónicas emitidas en Medicina General
      prescriptions_json: {
        type: DataTypes.JSON,
        allowNull: true,
        get() {
          return parseJsonSafe(this.getDataValue('prescriptions_json'), []);
        },
      },

      // Órdenes de laboratorio e interconsultas
      lab_orders_json: {
        type: DataTypes.JSON,
        allowNull: true,
        get() {
          return parseJsonSafe(this.getDataValue('lab_orders_json'), []);
        },
      },

      // Historial de signos vitales
      vitals_history_json: {
        type: DataTypes.JSON,
        allowNull: true,
        get() {
          return parseJsonSafe(this.getDataValue('vitals_history_json'), []);
        },
      },

      // Historial de notas SOAP de Medicina General
      soap_consultations_json: {
        type: DataTypes.JSON,
        allowNull: true,
        get() {
          return parseJsonSafe(this.getDataValue('soap_consultations_json'), []);
        },
      },
    },
    {
      tableName: 'general_medicine_records',
      underscored: true,
    }
  );

  GeneralMedicineRecord.associate = (models) => {
    GeneralMedicineRecord.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
    GeneralMedicineRecord.belongsTo(models.User, { foreignKey: 'doctor_id', as: 'doctor' });
  };

  return GeneralMedicineRecord;
};
