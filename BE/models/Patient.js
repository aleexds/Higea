'use strict';

module.exports = (sequelize, DataTypes) => {
  const Patient = sequelize.define(
    'Patient',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
      tenant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      medical_record_number: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      date_of_birth: { type: DataTypes.DATEONLY, allowNull: true },
      gender: { type: DataTypes.ENUM('M', 'F', 'other', 'unspecified'), defaultValue: 'unspecified' },
      blood_type: { type: DataTypes.STRING(10), allowNull: true },
      allergies: { type: DataTypes.TEXT, allowNull: true },
      chronic_conditions: { type: DataTypes.TEXT, allowNull: true },
      clinical_status: {
        type: DataTypes.ENUM('stable', 'observation', 'critical'),
        allowNull: false,
        defaultValue: 'stable',
      },
      insurance_info: { type: DataTypes.STRING(150), allowNull: true },
      emergency_contact: { type: DataTypes.STRING(150), allowNull: true },
      assigned_areas: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: null,
        get() {
          const raw = this.getDataValue('assigned_areas');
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
            this.setDataValue('assigned_areas', null);
          } else {
            const arr = Array.isArray(val) ? val : [String(val)];
            const deduped = [];
            const seen = new Set();
            arr.forEach((item) => {
              const clean = String(item || '').trim();
              if (!clean) return;
              const key = clean
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '');
              if (!seen.has(key)) {
                seen.add(key);
                deduped.push(clean);
              }
            });
            this.setDataValue('assigned_areas', deduped.length > 0 ? deduped : null);
          }
        },
      },
    },
    { tableName: 'patients', underscored: true }
  );

  Patient.associate = (models) => {
    Patient.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
    Patient.belongsTo(models.Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
    Patient.belongsToMany(models.User, {
      through: models.DoctorPatient,
      foreignKey: 'patient_id',
      otherKey: 'doctor_id',
      as: 'doctors',
    });
    Patient.hasMany(models.ClinicalOrder, { foreignKey: 'patient_id', as: 'clinicalOrders' });
    Patient.hasMany(models.DiagnosticStudy, { foreignKey: 'patient_id', as: 'diagnosticStudies' });
    Patient.hasMany(models.DiagnosticReport, { foreignKey: 'patient_id', as: 'diagnosticReports' });
    Patient.hasMany(models.Medication, { foreignKey: 'patient_id', as: 'medications' });
    Patient.hasMany(models.Appointment, { foreignKey: 'patient_id', as: 'appointments' });
    Patient.hasOne(models.DentalRecord, { foreignKey: 'patient_id', as: 'dentalRecord' });
    Patient.hasOne(models.PhysioRecord, { foreignKey: 'patient_id', as: 'physioRecord' });
    Patient.hasOne(models.NutritionRecord, { foreignKey: 'patient_id', as: 'nutritionRecord' });
    Patient.hasOne(models.GeneralMedicineRecord, { foreignKey: 'patient_id', as: 'generalMedicineRecord' });
  };

  return Patient;
};
