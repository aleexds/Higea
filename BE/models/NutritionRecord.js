'use strict';

module.exports = (sequelize, DataTypes) => {
  const NutritionRecord = sequelize.define(
    'NutritionRecord',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
      tenant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      doctor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      primary_goal: { type: DataTypes.STRING(255), allowNull: true },
      dietary_pattern: { type: DataTypes.STRING(100), allowNull: false, defaultValue: 'Mediterránea balanceada' },
      activity_level: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'moderate' },
      weight_kg: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 70.0 },
      height_cm: { type: DataTypes.DECIMAL(5, 1), allowNull: false, defaultValue: 170.0 },
      waist_cm: { type: DataTypes.DECIMAL(5, 1), allowNull: false, defaultValue: 84.0 },
      hip_cm: { type: DataTypes.DECIMAL(5, 1), allowNull: false, defaultValue: 96.0 },
      body_fat_pct: { type: DataTypes.DECIMAL(4, 1), allowNull: false, defaultValue: 24.0 },
      muscle_mass_pct: { type: DataTypes.DECIMAL(4, 1), allowNull: false, defaultValue: 38.0 },
      visceral_fat_level: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 7 },
      water_pct: { type: DataTypes.DECIMAL(4, 1), allowNull: false, defaultValue: 55.0 },
      kcal_target: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1950 },
      protein_g: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 120 },
      carbs_g: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 200 },
      fat_g: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 65 },
      fiber_g: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 30 },
      water_ml_target: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 2400 },
      allergies_intolerances: { type: DataTypes.TEXT, allowNull: true },
      clinical_precautions: { type: DataTypes.TEXT, allowNull: true },
      ai_nutrition_summary: { type: DataTypes.TEXT, allowNull: true },
      anthropometry_history_json: { type: DataTypes.JSON, allowNull: true },
      biochemical_markers_json: { type: DataTypes.JSON, allowNull: true },
      meal_plan_json: { type: DataTypes.JSON, allowNull: true },
      food_diary_notes_json: { type: DataTypes.JSON, allowNull: true },
    },
    { tableName: 'nutrition_records', underscored: true }
  );

  NutritionRecord.associate = (models) => {
    NutritionRecord.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
    NutritionRecord.belongsTo(models.Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
    NutritionRecord.belongsTo(models.User, { foreignKey: 'doctor_id', as: 'doctor' });
  };

  return NutritionRecord;
};
