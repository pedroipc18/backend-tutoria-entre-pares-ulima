import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const SessionMaterial = sequelize.define(
  'SessionMaterial',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    sessionId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: '',
    },
    url: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  },
  {
    tableName: 'session_materials',
    timestamps: true,
  }
);
