import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const SessionHistory = sequelize.define(
  'SessionHistory',
  {
    id: {
      type: DataTypes.STRING(64),
      primaryKey: true,
    },
    sessionId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    action: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    actorName: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    note: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: '',
    },
  },
  {
    tableName: 'session_histories',
    timestamps: false,
  }
);
