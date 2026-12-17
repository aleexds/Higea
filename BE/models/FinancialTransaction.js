'use strict';

module.exports = (sequelize, DataTypes) => {
  const FinancialTransaction = sequelize.define(
    'FinancialTransaction',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      patient_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      doctor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      appointment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      invoice_number: { type: DataTypes.STRING(40), allowNull: false },
      tx_type: {
        type: DataTypes.ENUM('income', 'expense'),
        allowNull: false,
        defaultValue: 'income',
      },
      category: { type: DataTypes.STRING(100), allowNull: false, defaultValue: 'Medicina General' },
      description: { type: DataTypes.STRING(255), allowNull: false },
      amount_usd: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      amount_crc: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      exchange_rate_used: { type: DataTypes.DECIMAL(10, 4), allowNull: false, defaultValue: 500 },
      payment_method: {
        type: DataTypes.ENUM('sinpe_movil', 'card', 'transfer', 'cash', 'insurance'),
        allowNull: false,
        defaultValue: 'sinpe_movil',
      },
      status: {
        type: DataTypes.ENUM('paid', 'pending', 'cancelled'),
        allowNull: false,
        defaultValue: 'paid',
      },
      occurred_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    { tableName: 'financial_transactions', underscored: true }
  );

  FinancialTransaction.associate = (models) => {
    if (models.Patient) {
      FinancialTransaction.belongsTo(models.Patient, { foreignKey: 'patient_id', as: 'patient' });
    }
    if (models.User) {
      FinancialTransaction.belongsTo(models.User, { foreignKey: 'doctor_id', as: 'doctor' });
    }
    if (models.Appointment) {
      FinancialTransaction.belongsTo(models.Appointment, { foreignKey: 'appointment_id', as: 'appointment' });
    }
  };

  return FinancialTransaction;
};
