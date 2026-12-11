'use strict';

module.exports = (sequelize, DataTypes) => {
  const UserTwoFactor = sequelize.define(
    'UserTwoFactor',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
      secret_encrypted: { type: DataTypes.TEXT, allowNull: false },
      enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      verified_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: 'user_two_factor',
      underscored: true,
    }
  );

  UserTwoFactor.associate = (models) => {
    UserTwoFactor.belongsTo(models.User, { foreignKey: 'user_id', as: 'user' });
  };

  return UserTwoFactor;
};
